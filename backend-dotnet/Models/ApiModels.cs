using System.Text.Json;

namespace CompreiNoTopo.Api.Models;

public sealed record LiveQuoteEntry(
    string Ticker,
    double Price,
    double? ChangePct,
    string Currency,
    string Source,
    string UpdatedAt);

public sealed record CandleBar(
    long Time,
    double Open,
    double High,
    double Low,
    double Close,
    long Volume);

public sealed record CandleResponsePayload(
    string Symbol,
    string ResolvedSymbol,
    string Name,
    string Exchange,
    string Currency,
    double? RegularMarketPrice,
    double? PreviousClose,
    double? ChangePct,
    double? DayHigh,
    double? DayLow,
    string Range,
    string Interval,
    bool IsIntraday,
    List<CandleBar> Bars,
    string FetchedAt);

public sealed record SearchResultItem(
    string Symbol,
    string DisplayTicker,
    string Name,
    string Exchange,
    string QuoteType,
    string AssetClass,
    string Currency,
    string Sector,
    double? Price = null,
    double? ChangePct = null,
    double? Volume = null,
    double? MarketCap = null);

public sealed record ServerCorporateEvent(
    string Id,
    string Ticker,
    string Kind,
    string ExDate,
    string? PaymentDate,
    double? AmountPerShare,
    double? Numerator,
    double? Denominator,
    string? SplitRatio,
    string Currency,
    string Source,
    string Label);

public sealed record DynamicAssetFundamentals(
    double? Pl,
    double? Pvp,
    double? Lpa,
    double? Vpa,
    double? ValorMercadoBi,
    double? LiquidezMediaM,
    double? RoePct,
    double? DividendYieldPct);

public sealed record DynamicAssetProfilePayload(
    string Ticker,
    string Name,
    string AssetClass,
    string Sector,
    string Exchange,
    string Currency,
    double Price,
    double? ChangePct,
    List<double> Sparkline,
    double? FiftyTwoWeekHigh,
    double? FiftyTwoWeekLow,
    double? Dy12m,
    List<double> AnnualDps5y,
    DynamicAssetFundamentals Fundamentals,
    List<ServerCorporateEvent> Events,
    string Source,
    bool BrapiEnhanced,
    string FetchedAt);

public sealed record NewsItemDto(
    string Id,
    string Title,
    string Publisher,
    string Link,
    string PublishedAt,
    string Category,
    List<string> RelatedTickers,
    string Source);

public sealed record LogoProxyResult(
    byte[]? Body,
    string ContentType);

public sealed record IssueCodeRequest(
    string ClientId,
    string RedirectUri,
    string CodeChallenge,
    string? State,
    string? Scope);

public sealed record TokenExchangeRequest(
    string? GrantType,
    string? Code,
    string? ClientId,
    string? RedirectUri,
    string? CodeVerifier);

public sealed record AnalyzeAssetRequest(
    string? Ticker,
    string? Name,
    string? AssetClass,
    string? Sector,
    double? Price,
    string? Currency,
    JsonElement? Fundamentals,
    JsonElement? Valuation,
    double? Score,
    JsonElement? DreSummary,
    bool? ForceRefresh);

public sealed record MarketBriefingRequest(
    JsonElement? Headlines,
    JsonElement? Indices,
    JsonElement? Focus,
    JsonElement? FocusSummary,
    List<string>? PortfolioTickers,
    JsonElement? AllocationSummary,
    bool? ForceRefresh);

public sealed record ImportSheetSample(
    string? SheetName,
    List<string>? Headers,
    int? RowCount,
    List<Dictionary<string, JsonElement>>? SampleRows);

public sealed record AnalyzeImportRequest(
    string? FileName,
    string? FileType,
    List<ImportSheetSample>? Sheets,
    bool? ForceRefresh);
