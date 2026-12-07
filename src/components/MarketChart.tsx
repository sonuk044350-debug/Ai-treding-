import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Camera, Layers, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import type { MarketSnapshot, MasterVerdict, PriceAlert, Timeframe } from '../types/tradex.ts';

interface MarketChartProps {
  snapshot: MarketSnapshot | null;
  loading: boolean;
  error: string | null;
  activeTrade: {
    entry: number;
    stopLoss: number;
    takeProfit1: number;
    takeProfit2: number;
    signal: string;
  } | null;
  masterVerdict: MasterVerdict | null;
  alerts: PriceAlert[];
  decimals: number;
  onRefresh: () => void;
  onAddAlert: (targetPrice: number, condition: 'ABOVE' | 'BELOW') => void;
  onDeleteAlert: (id: string) => void;
  onSaveChartScreenshot: (dataUrl: string) => void;
  onChangeTimeframe: (tf: Timeframe) => void;
}

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];

function computeEmaSeries(closes: number[], period: number): number[] {
  if (closes.length === 0) return [];
  const k = 2 / (period + 1);
  const out = [closes[0]];
  for (let i = 1; i < closes.length; i++) {
    out.push(closes[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

export const MarketChart: React.FC<MarketChartProps> = ({
  snapshot,
  loading,
  error,
  activeTrade,
  masterVerdict,
  alerts,
  decimals,
  onRefresh,
  onAddAlert,
  onDeleteAlert,
  onSaveChartScreenshot,
  onChangeTimeframe,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showSmc, setShowSmc] = useState(true);
  const [showEma, setShowEma] = useState(true);
  const [visibleCount, setVisibleCount] = useState(72);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [alertInput, setAlertInput] = useState('');

  const candles = snapshot?.candles ?? [];
  const visibleCandles = useMemo(() => {
    if (candles.length === 0) return [];
    return candles.slice(-visibleCount);
  }, [candles, visibleCount]);

  const ema20Series = useMemo(() => {
    if (candles.length === 0) return [];
    return computeEmaSeries(
      candles.map((c) => c.close),
      20,
    ).slice(-visibleCount);
  }, [candles, visibleCount]);

  const ema50Series = useMemo(() => {
    if (candles.length === 0) return [];
    return computeEmaSeries(
      candles.map((c) => c.close),
      50,
    ).slice(-visibleCount);
  }, [candles, visibleCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || visibleCandles.length === 0) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#090E17';
      ctx.fillRect(0, 0, w, h);

      const padLeft = 10;
      const padRight = 72;
      const padTop = 16;
      const padBot = 28;
      const plotW = w - padLeft - padRight;
      const plotH = h - padTop - padBot;

      let minP = Math.min(...visibleCandles.map((c) => c.low));
      let maxP = Math.max(...visibleCandles.map((c) => c.high));

      if (activeTrade) {
        minP = Math.min(minP, activeTrade.stopLoss, activeTrade.entry);
        maxP = Math.max(maxP, activeTrade.takeProfit2, activeTrade.entry);
      }

      const rangePad = (maxP - minP) * 0.08 || 1;
      minP -= rangePad;
      maxP += rangePad;
      const priceSpan = maxP - minP;

      const yOf = (price: number) => padTop + ((maxP - price) / priceSpan) * plotH;
      const stepX = plotW / visibleCandles.length;
      const candleW = Math.max(2, Math.min(12, stepX * 0.66));

      // Grid lines + right Y-axis labels
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      for (let i = 0; i <= 5; i++) {
        const py = padTop + (i / 5) * plotH;
        const pVal = maxP - (i / 5) * priceSpan;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padLeft, py);
        ctx.lineTo(w - padRight, py);
        ctx.stroke();

        ctx.fillStyle = '#94A3B8';
        ctx.fillText(pVal.toFixed(decimals), w - padRight + 6, py + 4);
      }

      // SMC & ICT Zones (FVG & Order Blocks & BSL/SSL)
      if (showSmc && snapshot?.smcZones) {
        snapshot.smcZones.forEach((zone) => {
          const topY = yOf(zone.top);
          const botY = yOf(zone.bottom);
          if (zone.type === 'BSL' || zone.type === 'SSL') {
            if (topY >= padTop && topY <= h - padBot) {
              ctx.save();
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = zone.type === 'BSL' ? '#F59E0B' : '#38BDF8';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(padLeft, topY);
              ctx.lineTo(w - padRight, topY);
              ctx.stroke();
              ctx.fillStyle = zone.type === 'BSL' ? '#FBBF24' : '#7DD3FC';
              ctx.fillText(zone.type, padLeft + 6, topY - 4);
              ctx.restore();
            }
          } else {
            const boxH = Math.max(3, botY - topY);
            const isBull = zone.type.includes('BULL');
            const isFvg = zone.type.includes('FVG');
            ctx.fillStyle = isBull
              ? isFvg
                ? 'rgba(16, 185, 129, 0.12)'
                : 'rgba(14, 165, 233, 0.14)'
              : isFvg
                ? 'rgba(239, 68, 68, 0.12)'
                : 'rgba(245, 158, 11, 0.14)';
            ctx.fillRect(padLeft, topY, plotW, boxH);
            ctx.fillStyle = isBull ? 'rgba(52, 211, 153, 0.8)' : 'rgba(251, 113, 133, 0.8)';
            ctx.font = '10px "JetBrains Mono", monospace';
            ctx.fillText(zone.label, padLeft + 6, topY + 11);
          }
        });
      }

      // Volume bars at bottom 15%
      const maxVol = Math.max(...visibleCandles.map((c) => c.volume), 1);
      visibleCandles.forEach((c, idx) => {
        const cx = padLeft + idx * stepX + stepX / 2;
        const vh = (c.volume / maxVol) * (plotH * 0.16);
        ctx.fillStyle = c.close >= c.open ? 'rgba(16, 185, 129, 0.22)' : 'rgba(239, 68, 68, 0.22)';
        ctx.fillRect(cx - candleW / 2, padTop + plotH - vh, candleW, vh);
      });

      // Candlesticks
      visibleCandles.forEach((c, idx) => {
        const cx = padLeft + idx * stepX + stepX / 2;
        const isUp = c.close >= c.open;
        const color = isUp ? '#10B981' : '#EF4444';
        const openY = yOf(c.open);
        const closeY = yOf(c.close);
        const highY = yOf(c.high);
        const lowY = yOf(c.low);

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, highY);
        ctx.lineTo(cx, lowY);
        ctx.stroke();

        ctx.fillStyle = color;
        const bodyTop = Math.min(openY, closeY);
        const bodyH = Math.max(1.5, Math.abs(closeY - openY));
        ctx.fillRect(cx - candleW / 2, bodyTop, candleW, bodyH);
      });

      // EMA 20 & EMA 50 Lines
      if (showEma) {
        const drawLine = (series: number[], stroke: string) => {
          if (series.length < 2) return;
          ctx.beginPath();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.5;
          series.forEach((val, idx) => {
            const x = padLeft + idx * stepX + stepX / 2;
            const y = yOf(val);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        };
        drawLine(ema20Series, '#38BDF8');
        drawLine(ema50Series, '#F59E0B');
      }

      // Active Trade Entry / SL / TP1 / TP2 levels
      if (activeTrade) {
        const levels: Array<{ price: number; color: string; label: string }> = [
          { price: activeTrade.entry, color: '#F8FAFC', label: `ENTRY ${activeTrade.entry.toFixed(decimals)}` },
          { price: activeTrade.stopLoss, color: '#EF4444', label: `SL ${activeTrade.stopLoss.toFixed(decimals)}` },
          { price: activeTrade.takeProfit1, color: '#10B981', label: `TP1 ${activeTrade.takeProfit1.toFixed(decimals)}` },
          { price: activeTrade.takeProfit2, color: '#34D399', label: `TP2 ${activeTrade.takeProfit2.toFixed(decimals)}` },
        ];
        levels.forEach((lvl) => {
          const ly = yOf(lvl.price);
          if (ly >= padTop && ly <= h - padBot) {
            ctx.save();
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = lvl.color;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(padLeft, ly);
            ctx.lineTo(w - padRight, ly);
            ctx.stroke();
            ctx.fillStyle = lvl.color;
            ctx.font = '10px "JetBrains Mono", monospace';
            ctx.fillText(lvl.label, w - padRight - 115, ly - 4);
            ctx.restore();
          }
        });
      }

      // Live Price Marker on Right Axis
      const lastCandle = visibleCandles[visibleCandles.length - 1];
      const liveY = yOf(lastCandle.close);
      ctx.fillStyle = lastCandle.close >= lastCandle.open ? '#10B981' : '#EF4444';
      ctx.fillRect(w - padRight + 2, liveY - 9, padRight - 4, 18);
      ctx.fillStyle = '#070B12';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.fillText(lastCandle.close.toFixed(decimals), w - padRight + 6, liveY + 3.5);

      // Crosshair hover
      if (hoverIdx !== null && visibleCandles[hoverIdx]) {
        const c = visibleCandles[hoverIdx];
        const hx = padLeft + hoverIdx * stepX + stepX / 2;
        const hy = yOf(c.close);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
        ctx.beginPath();
        ctx.moveTo(hx, padTop);
        ctx.lineTo(hx, h - padBot);
        ctx.moveTo(padLeft, hy);
        ctx.lineTo(w - padRight, hy);
        ctx.stroke();
        ctx.restore();
      }
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [visibleCandles, ema20Series, ema50Series, showSmc, showEma, activeTrade, hoverIdx, snapshot, decimals]);

  const hoveredCandle =
    hoverIdx !== null && visibleCandles[hoverIdx]
      ? visibleCandles[hoverIdx]
      : visibleCandles[visibleCandles.length - 1] ?? null;

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || visibleCandles.length === 0) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left - 10;
    const plotW = rect.width - 82;
    const idx = Math.floor((x / plotW) * visibleCandles.length);
    if (idx >= 0 && idx < visibleCandles.length) setHoverIdx(idx);
    else setHoverIdx(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setVisibleCount((prev) => Math.max(24, Math.min(160, prev + (e.deltaY > 0 ? 8 : -8))));
  };

  const handleCapture = () => {
    if (!canvasRef.current) return;
    onSaveChartScreenshot(canvasRef.current.toDataURL('image/png'));
  };

  return (
    <div className="flex flex-col h-full bg-[#090E17] border border-white/10 rounded-xl overflow-hidden">
      {/* Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#0D1420]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-sm text-slate-100">
              {snapshot?.symbol ?? 'Market'}
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-amber-400">
              {snapshot ? snapshot.price.toFixed(decimals) : '—'}
            </span>
            {snapshot && (
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs tabular-nums ${
                  snapshot.changePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {snapshot.changePct >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                {snapshot.changePct >= 0 ? '+' : ''}
                {snapshot.changePct}%
              </span>
            )}
          </div>
          {snapshot && (
            <div className="hidden xl:flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
              <span>RSI {snapshot.rsi14}</span>
              <span>·</span>
              <span>ATR {snapshot.atr14.toFixed(decimals)}</span>
              <span>·</span>
              <span>{snapshot.trendBias}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          <div className="flex items-center bg-[#070B12] p-0.5 rounded-lg border border-white/10">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onChangeTimeframe(tf)}
                className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                  snapshot?.timeframe === tf
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSmc((s) => !s)}
            className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 min-h-[36px] ${
              showSmc
                ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                : 'border-white/10 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle SMC/ICT Zones (OB, FVG, BSL/SSL)"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>SMC/ICT</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEma((s) => !s)}
            className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              showEma
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : 'border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            EMA 20/50
          </button>

          <button
            type="button"
            onClick={handleCapture}
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-amber-300 hover:border-amber-400/40 min-h-[36px] min-w-[36px] flex items-center justify-center"
            title="Save Chart Screenshot"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-slate-100 min-h-[36px] min-w-[36px] flex items-center justify-center"
            title="Refresh Live Market Feed"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* OHLC Readout Strip */}
      {hoveredCandle && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-mono tabular-nums text-slate-400 bg-[#070B12]/70 border-b border-white/5">
          <div className="flex items-center gap-3">
            <span>O {hoveredCandle.open.toFixed(decimals)}</span>
            <span>H {hoveredCandle.high.toFixed(decimals)}</span>
            <span>L {hoveredCandle.low.toFixed(decimals)}</span>
            <span>C {hoveredCandle.close.toFixed(decimals)}</span>
          </div>
          <div className="text-slate-400 truncate max-w-[280px]">
            {snapshot?.source} · {snapshot?.liquiditySummary}
          </div>
        </div>
      )}

      {/* Main Canvas Viewport */}
      <div ref={containerRef} className="relative flex-1 min-h-[240px]">
        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-rose-400">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 px-4 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
            >
              Retry Live Feed
            </button>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverIdx(null)}
            onWheel={handleWheel}
            className="w-full h-full block cursor-crosshair"
          />
        )}

        {/* Probability Meter Overlay if Master Verdict active */}
        {masterVerdict && (
          <div className="absolute top-2.5 left-2.5 bg-[#070B12]/90 border border-white/10 rounded-lg px-3 py-2 text-xs pointer-events-none">
            <div className="flex items-center gap-2 font-mono">
              <span
                className={`font-bold ${
                  masterVerdict.signal === 'BUY'
                    ? 'text-emerald-400'
                    : masterVerdict.signal === 'SELL'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }`}
              >
                MASTER: {masterVerdict.signal}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-200">{masterVerdict.confidence}% Conf</span>
              <span className="text-slate-400">·</span>
              <span className="text-sky-300">R:R {masterVerdict.riskReward}</span>
            </div>
            <div className="mt-1.5 w-48 h-1.5 bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className="bg-emerald-500 h-full"
                style={{ width: `${masterVerdict.probabilityBull}%` }}
              />
              <div
                className="bg-rose-500 h-full"
                style={{ width: `${masterVerdict.probabilityBear}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Price Alert Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-white/10 bg-[#0D1420]">
        <div className="flex items-center gap-2">
          <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <input
            type="number"
            step="any"
            value={alertInput}
            onChange={(e) => setAlertInput(e.target.value)}
            placeholder={snapshot ? `Alert @ ${snapshot.price.toFixed(decimals)}` : 'Target price'}
            className="w-32 px-2.5 py-1.5 text-xs font-mono bg-[#070B12] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={() => {
              const p = Number(alertInput);
              if (!Number.isFinite(p) || p <= 0 || !snapshot) return;
              onAddAlert(p, p >= snapshot.price ? 'ABOVE' : 'BELOW');
              setAlertInput('');
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 whitespace-nowrap shrink-0 min-h-[34px]"
          >
            Set Alert
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto max-w-full">
          {alerts
            .filter((a) => a.symbol === snapshot?.symbol)
            .slice(0, 3)
            .map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onDeleteAlert(a.id)}
                className={`px-2 py-1 rounded text-[11px] font-mono border whitespace-nowrap shrink-0 ${
                  a.triggered
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-[#070B12] border-white/10 text-slate-300 hover:border-rose-400/50'
                }`}
                title="Click to remove alert"
              >
                {a.condition === 'ABOVE' ? '≥' : '≤'} {a.targetPrice.toFixed(decimals)}
                {a.triggered ? ' · HIT' : ''} ×
              </button>
            ))}
        </div>
      </div>
    </div>
  );
};
