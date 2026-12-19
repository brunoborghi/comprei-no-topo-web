// Referência oficial OpenSpec para o App Flutter (Repo B)
// Camada de autenticação Bearer JWT + Allowlist Gate compatível com Node.js Preview e .NET 10 Cloud Run.
//
// Dependências esperadas no pubspec.yaml:
//   firebase_auth, google_sign_in, http (ou dio)
//
// Build/Run apontando para o backend Node.js ou .NET 10:
//   flutter run --dart-define=API_BASE_URL=https://sua-api-cloud-run.run.app

import 'dart:convert';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

enum CntAuthGateStatus {
  checking,
  unauthenticated,
  forbidden,
  authorized,
}

class CntAuthMe {
  final String uid;
  final String email;
  final String name;
  final String authProvider;
  final String serverRuntime;
  final String serverVersion;
  final String scalarUrl;

  const CntAuthMe({
    required this.uid,
    required this.email,
    required this.name,
    required this.authProvider,
    required this.serverRuntime,
    required this.serverVersion,
    required this.scalarUrl,
  });

  factory CntAuthMe.fromJson(Map<String, dynamic> json) {
    return CntAuthMe(
      uid: (json['uid'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      name: (json['name'] ?? 'Investidor').toString(),
      authProvider: (json['authProvider'] ?? 'firebase_oidc').toString(),
      serverRuntime: (json['serverRuntime'] ?? 'unknown').toString(),
      serverVersion: (json['serverVersion'] ?? '2.5.0').toString(),
      scalarUrl: (json['scalarUrl'] ?? '/scalar').toString(),
    );
  }
}

class CntAuthVerificationResult {
  final CntAuthGateStatus status;
  final CntAuthMe? profile;
  final String? email;
  final String? errorMessage;

  const CntAuthVerificationResult({
    required this.status,
    this.profile,
    this.email,
    this.errorMessage,
  });
}

/// Cliente HTTP autenticado para todas as chamadas /api/* e carregamento protegido de logos.
class CntApiAuthClient {
  CntApiAuthClient({
    String? baseUrl,
    FirebaseAuth? firebaseAuth,
    http.Client? httpClient,
    this.onForbidden,
  })  : baseUrl = (baseUrl ??
                const String.fromEnvironment(
                  'API_BASE_URL',
                  defaultValue: 'http://127.0.0.1:3000',
                ))
            .replaceAll(RegExp(r'/+$'), ''),
        _auth = firebaseAuth ?? FirebaseAuth.instance,
        _http = httpClient ?? http.Client();

  final String baseUrl;
  final FirebaseAuth _auth;
  final http.Client _http;
  final void Function(String? email, String message)? onForbidden;

  Future<String?> getBearerToken({bool forceRefresh = false}) async {
    final user = _auth.currentUser;
    if (user == null) return null;
    try {
      return await user.getIdToken(forceRefresh);
    } catch (_) {
      return null;
    }
  }

  /// Cabeçalhos prontos para CachedNetworkImage / Image.network em /api/market/logo/:ticker
  Future<Map<String, String>> buildImageAuthHeaders() async {
    final token = await getBearerToken();
    if (token == null || token.isEmpty) return const {};
    return {'Authorization': 'Bearer $token'};
  }

  Uri buildUri(String path, [Map<String, String>? queryParameters]) {
    final normalized = path.startsWith('/') ? path : '/$path';
    return Uri.parse('$baseUrl$normalized').replace(queryParameters: queryParameters);
  }

  /// Valida sessão Google atual na allowlist do servidor via GET /api/auth/me
  Future<CntAuthVerificationResult> verifyBackendAccess() async {
    final user = _auth.currentUser;
    if (user == null) {
      return const CntAuthVerificationResult(
        status: CntAuthGateStatus.unauthenticated,
      );
    }

    final token = await getBearerToken(forceRefresh: true);
    if (token == null || token.isEmpty) {
      return const CntAuthVerificationResult(
        status: CntAuthGateStatus.unauthenticated,
        errorMessage: 'Não foi possível obter o token da conta Google.',
      );
    }

    try {
      final res = await _http.get(
        buildUri('/api/auth/me'),
        headers: {
          'Authorization': 'Bearer $token',
          'Accept': 'application/json',
        },
      );

      final Map<String, dynamic> body = res.body.isNotEmpty
          ? (jsonDecode(res.body) as Map<String, dynamic>)
          : <String, dynamic>{};

      if (res.statusCode == 200) {
        return CntAuthVerificationResult(
          status: CntAuthGateStatus.authorized,
          profile: CntAuthMe.fromJson(body),
          email: user.email,
        );
      }

      if (res.statusCode == 403) {
        final msg = (body['error'] ?? 'Conta não autorizada na allowlist do servidor.').toString();
        final email = (body['email'] ?? user.email)?.toString();
        onForbidden?.call(email, msg);
        return CntAuthVerificationResult(
          status: CntAuthGateStatus.forbidden,
          email: email,
          errorMessage: msg,
        );
      }

      return CntAuthVerificationResult(
        status: CntAuthGateStatus.unauthenticated,
        errorMessage: (body['error'] ?? 'Sessão expirada ou inválida.').toString(),
      );
    } catch (_) {
      return const CntAuthVerificationResult(
        status: CntAuthGateStatus.unauthenticated,
        errorMessage: 'Falha de conexão com o backend de autenticação.',
      );
    }
  }

  /// GET autenticado com retry automático de 1x em 401 (refresh de token)
  Future<http.Response> get(String path, {Map<String, String>? query}) async {
    return _sendWithRetry((token) {
      return _http.get(
        buildUri(path, query),
        headers: {
          'Authorization': 'Bearer $token',
          'Accept': 'application/json',
        },
      );
    });
  }

  /// POST JSON autenticado com retry automático de 1x em 401 (refresh de token)
  Future<http.Response> postJson(String path, Map<String, dynamic> payload) async {
    final encoded = jsonEncode(payload);
    return _sendWithRetry((token) {
      return _http.post(
        buildUri(path),
        headers: {
          'Authorization': 'Bearer $token',
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: encoded,
      );
    });
  }

  Future<http.Response> _sendWithRetry(
    Future<http.Response> Function(String token) requestFn,
  ) async {
    final token = await getBearerToken(forceRefresh: false);
    if (token == null || token.isEmpty) {
      return http.Response(
        jsonEncode({'error': 'Sessão não autenticada.', 'code': 'UNAUTHENTICATED'}),
        401,
        headers: {'content-type': 'application/json'},
      );
    }

    var res = await requestFn(token);

    if (res.statusCode == 401) {
      final refreshed = await getBearerToken(forceRefresh: true);
      if (refreshed != null && refreshed.isNotEmpty && refreshed != token) {
        res = await requestFn(refreshed);
      }
    }

    if (res.statusCode == 403) {
      try {
        final body = jsonDecode(res.body) as Map<String, dynamic>;
        final code = body['code']?.toString();
        if (code == 'EMAIL_NOT_ALLOWLISTED' || code == 'EMAIL_NOT_VERIFIED') {
          onForbidden?.call(
            body['email']?.toString() ?? _auth.currentUser?.email,
            (body['error'] ?? 'Conta sem permissão de acesso.').toString(),
          );
        }
      } catch (_) {
        // ignore non-json 403
      }
    }

    return res;
  }
}
