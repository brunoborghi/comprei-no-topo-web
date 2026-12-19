// Referência oficial OpenSpec para o App Flutter (Repo B) — Equalizada com Dio (^5.11.1)
// Camada de autenticação Bearer JWT + Allowlist Gate compatível com .NET 10 Cloud Run e Node.js Preview.
//
// Dependências usadas no pubspec.yaml real do Flutter:
//   firebase_auth: ^7.2.0, google_sign_in: ^7.2.0, dio: ^5.11.1
//
// Build/Run apontando para o backend .NET 10 no Cloud Run:
//   flutter run --dart-define=API_BASE_URL=https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app

import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart';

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
      serverRuntime: (json['serverRuntime'] ?? 'dotnet-10').toString(),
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

/// Cliente autenticado sobre Dio para todas as chamadas /api/* e logos protegidos.
class CntApiAuthClient {
  static const String defaultProductionApiUrl =
      'https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app';

  CntApiAuthClient({
    String? baseUrl,
    FirebaseAuth? firebaseAuth,
    Dio? dio,
    this.onForbidden,
  })  : baseUrl = (baseUrl ??
                const String.fromEnvironment(
                  'API_BASE_URL',
                  defaultValue: defaultProductionApiUrl,
                ))
            .replaceAll(RegExp(r'/+$'), ''),
        _auth = firebaseAuth ?? FirebaseAuth.instance {
    _dio = dio ??
        Dio(
          BaseOptions(
            baseUrl: this.baseUrl,
            connectTimeout: const Duration(seconds: 12),
            receiveTimeout: const Duration(seconds: 25),
            headers: const {'Accept': 'application/json'},
          ),
        );
    _dio.interceptors.add(createAuthInterceptor());
  }

  final String baseUrl;
  final FirebaseAuth _auth;
  late final Dio _dio;
  final void Function(String? email, String message)? onForbidden;

  Dio get dio => _dio;

  Future<String?> getBearerToken({bool forceRefresh = false}) async {
    final user = _auth.currentUser;
    if (user == null) return null;
    try {
      return await user.getIdToken(forceRefresh);
    } catch (_) {
      return null;
    }
  }

  /// Cabeçalhos prontos para Image.network / SvgPicture.network em /api/market/logo/{ticker}
  Future<Map<String, String>> buildImageAuthHeaders() async {
    final token = await getBearerToken();
    if (token == null || token.isEmpty) return const {};
    return {'Authorization': 'Bearer $token'};
  }

  /// Interceptor Dio para injetar Authorization: Bearer e tentar refresh 1x em 401.
  Interceptor createAuthInterceptor() {
    return InterceptorsWrapper(
      onRequest: (options, handler) async {
        final isPublicHealth = options.path == '/api/health';
        if (!isPublicHealth) {
          final token = await getBearerToken(forceRefresh: false);
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
        }
        handler.next(options);
      },
      onError: (err, handler) async {
        final status = err.response?.statusCode;
        final alreadyRetried = err.requestOptions.extra['_authRetried'] == true;

        if (status == 401 && !alreadyRetried) {
          final refreshed = await getBearerToken(forceRefresh: true);
          if (refreshed != null && refreshed.isNotEmpty) {
            final opts = err.requestOptions;
            opts.extra['_authRetried'] = true;
            opts.headers['Authorization'] = 'Bearer $refreshed';
            try {
              final retryRes = await _dio.fetch<dynamic>(opts);
              return handler.resolve(retryRes);
            } catch (_) {
              // fallback to original error
            }
          }
        }

        if (status == 403) {
          final data = err.response?.data;
          if (data is Map<String, dynamic>) {
            final code = data['code']?.toString();
            if (code == 'EMAIL_NOT_ALLOWLISTED' || code == 'EMAIL_NOT_VERIFIED') {
              onForbidden?.call(
                data['email']?.toString() ?? _auth.currentUser?.email,
                (data['error'] ?? 'Conta sem permissão de acesso.').toString(),
              );
            }
          }
        }

        handler.next(err);
      },
    );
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
      final res = await _dio.get<Map<String, dynamic>>(
        '/api/auth/me',
        options: Options(
          headers: {'Authorization': 'Bearer $token'},
          validateStatus: (code) => code != null && code < 500,
        ),
      );

      final body = res.data ?? <String, dynamic>{};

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
        errorMessage: 'Falha de conexão com o backend .NET 10.',
      );
    }
  }
}
