from __future__ import annotations

import io
import math
from typing import Any, Literal

import matplotlib

matplotlib.use("Agg")

import numpy as np
import seaborn as sns
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from matplotlib.ticker import FuncFormatter, MaxNLocator
from PIL import Image, ImageDraw, ImageOps

ScaleMode = Literal["log10", "linear"]
ChartType = Literal["bar", "lollipop", "line"]


def _format_human_int(val: float, _pos: int | None = None) -> str:
    if val >= 1_000_000:
        return f"{val / 1_000_000:.1f}M" if val % 1_000_000 else f"{int(val // 1_000_000)}M"
    if val >= 1_000:
        return f"{val / 1_000:.0f}K" if val >= 10_000 else f"{val / 1_000:.1f}K"
    return f"{int(round(val))}"


def _compute_rolling_mean(
    years: list[int], values: list[float], window: int = 5
) -> tuple[list[int], list[float]]:
    """Compute a centered 5-year rolling average across observed fatal years."""
    if len(years) < 3:
        return [], []
    half = window // 2
    out_x: list[int] = []
    out_y: list[float] = []
    for i, yr in enumerate(years):
        lo = max(0, i - half)
        hi = min(len(years), i + half + 1)
        out_x.append(yr)
        out_y.append(float(np.mean(values[lo:hi])))
    return out_x, out_y


def _postprocess_with_pillow(raw_png_bytes: bytes) -> bytes:
    """Use Pillow to apply a crisp archival hairline border and optimize PNG output."""
    with Image.open(io.BytesIO(raw_png_bytes)) as img:
        rgb = img.convert("RGB")
        framed = ImageOps.expand(rgb, border=1, fill="#E2E8F0")
        draw = ImageDraw.Draw(framed)
        # Subtle top calibration hairline inside the border
        w, _h = framed.size
        draw.line([(1, 1), (w - 2, 1)], fill="#1D4ED8", width=3)

        output = io.BytesIO()
        framed.save(output, format="PNG", optimize=True)
        return output.getvalue()


def render_country_chart(
    analytics: dict[str, Any],
    scale: ScaleMode = "log10",
    chart_type: ChartType = "bar",
    show_trend: bool = True,
    dpi: int = 150,
) -> bytes:
    """Render an annual fatality graphic using Seaborn styling, Matplotlib Figure API, and Pillow."""
    country: str = analytics["country"]
    filter_label: str = analytics["disaster_type_filter"]
    series: list[dict[str, Any]] = analytics["yearly_series"]
    summary: dict[str, Any] = analytics["summary"]

    # Configure Seaborn aesthetics on an isolated style context (thread-safe with Figure API)
    palette = sns.color_palette(["#1D4ED8", "#0F172A", "#B91C1C", "#475569"])
    primary_blue = palette[0]
    deep_slate = palette[1]
    peak_crimson = palette[2]
    muted_slate = palette[3]

    rc_params = {
        "axes.facecolor": "#FFFFFF",
        "figure.facecolor": "#FFFFFF",
        "axes.edgecolor": "#CBD5E1",
        "axes.linewidth": 0.9,
        "grid.color": "#E2E8F0",
        "grid.linestyle": "-",
        "grid.linewidth": 0.7,
        "text.color": "#0F172A",
        "axes.labelcolor": "#334155",
        "xtick.color": "#475569",
        "ytick.color": "#475569",
        "font.family": "DejaVu Sans",
    }

    with sns.axes_style("whitegrid", rc=rc_params):
        fig = Figure(figsize=(11.2, 5.6), dpi=dpi, facecolor="#FFFFFF")
        FigureCanvasAgg(fig)
        ax = fig.add_subplot(111)

        fatal_points = [pt for pt in series if pt["killed"] > 0]

        if not fatal_points:
            ax.set_axis_off()
            ax.text(
                0.5,
                0.56,
                f"No Recorded Fatalities for {country}",
                ha="center",
                va="center",
                fontsize=15,
                fontweight="bold",
                color="#0F172A",
                transform=ax.transAxes,
            )
            sub_msg = (
                f"Filter: {filter_label} · {summary['total_events']} total disaster event(s) recorded with 0 reported deaths."
            )
            ax.text(
                0.5,
                0.44,
                sub_msg,
                ha="center",
                va="center",
                fontsize=10.5,
                color="#64748B",
                transform=ax.transAxes,
            )
            buf = io.BytesIO()
            fig.savefig(buf, format="png", dpi=dpi, bbox_inches="tight", pad_inches=0.3)
            return _postprocess_with_pillow(buf.getvalue())

        years = [pt["year"] for pt in fatal_points]
        killed = [pt["killed"] for pt in fatal_points]

        if scale == "log10":
            y_vals = [math.log10(k) for k in killed]
            y_label = r"$\log_{10}(\mathrm{Killed})$"
            scale_subtitle = r"Base-10 Logarithmic Scale — $\log_{10}$(Annual Fatalities)"
        else:
            y_vals = [float(k) for k in killed]
            y_label = "Number Killed"
            scale_subtitle = "Linear Scale — Annual Fatalities"

        # Identify peak year
        peak_idx = int(np.argmax(killed))
        peak_year = years[peak_idx]
        peak_killed = killed[peak_idx]
        peak_y = y_vals[peak_idx]

        # Plot geometry
        if chart_type == "bar":
            span = max(years) - min(years) if len(years) > 1 else 1
            bar_width = 0.78 if span <= 45 else 0.85
            colors = [peak_crimson if i == peak_idx else primary_blue for i in range(len(years))]
            ax.bar(
                years,
                y_vals,
                width=bar_width,
                color=colors,
                alpha=0.88,
                edgecolor="#FFFFFF",
                linewidth=0.45,
                zorder=3,
            )
        elif chart_type == "lollipop":
            for i, (yr, yv) in enumerate(zip(years, y_vals)):
                col = peak_crimson if i == peak_idx else "#94A3B8"
                ax.vlines(yr, 0, yv, color=col, linewidth=1.6, alpha=0.85, zorder=2)
            dot_colors = [peak_crimson if i == peak_idx else primary_blue for i in range(len(years))]
            dot_sizes = [68 if i == peak_idx else 36 for i in range(len(years))]
            ax.scatter(
                years,
                y_vals,
                c=dot_colors,
                s=dot_sizes,
                edgecolors="#FFFFFF",
                linewidths=0.9,
                zorder=4,
            )
        else:  # line
            ax.fill_between(
                years,
                0,
                y_vals,
                color=primary_blue,
                alpha=0.10,
                zorder=2,
            )
            ax.plot(
                years,
                y_vals,
                color=primary_blue,
                linewidth=2.0,
                marker="o",
                markersize=4.5,
                markerfacecolor="#FFFFFF",
                markeredgecolor=primary_blue,
                markeredgewidth=1.4,
                zorder=3,
            )
            ax.scatter(
                [peak_year],
                [peak_y],
                color=peak_crimson,
                s=76,
                edgecolors="#FFFFFF",
                linewidths=1.2,
                zorder=5,
            )

        # Optional 5-year rolling trend overlay
        if show_trend and len(years) >= 4:
            tx, ty = _compute_rolling_mean(years, y_vals, window=5)
            ax.plot(
                tx,
                ty,
                color=deep_slate,
                linewidth=1.8,
                linestyle="--",
                alpha=0.85,
                label="5-Year Rolling Mean",
                zorder=5,
            )

        # Clean Seaborn despine
        sns.despine(fig=fig, ax=ax, top=True, right=True)
        ax.xaxis.grid(False)
        ax.yaxis.grid(True, linestyle="-", linewidth=0.65, color="#E2E8F0")

        # X-axis limits & integer year ticks
        min_yr, max_yr = min(years), max(years)
        pad_x = max(1, int((max_yr - min_yr) * 0.04))
        ax.set_xlim(min_yr - pad_x, max_yr + pad_x)
        ax.xaxis.set_major_locator(MaxNLocator(nbins=10, integer=True))

        # Y-axis formatting & headroom for annotation
        max_y = max(y_vals)
        if scale == "log10":
            top_lim = max(1.2, math.ceil((max_y + 0.55) * 2) / 2)
            ax.set_ylim(0, top_lim)

            def _log_tick_fmt(val: float, _pos: int | None = None) -> str:
                if abs(val - round(val)) < 1e-6:
                    exp = int(round(val))
                    actual = 10**exp
                    return f"{exp}  ({_format_human_int(actual)})"
                return f"{val:.1f}"

            ax.yaxis.set_major_locator(MaxNLocator(nbins=7, integer=False))
            ax.yaxis.set_major_formatter(FuncFormatter(_log_tick_fmt))
        else:
            top_lim = max(5.0, max_y * 1.18)
            ax.set_ylim(0, top_lim)
            ax.yaxis.set_major_formatter(FuncFormatter(_format_human_int))

        # Peak annotation with smart horizontal alignment
        mid_yr = (min_yr + max_yr) / 2.0
        ha = "right" if peak_year > mid_yr else "left"
        dx = -16 if peak_year > mid_yr else 16
        peak_text = (
            f"Peak {peak_year}: {peak_killed:,} killed ($\\log_{{10}}$ = {peak_y:.2f})"
            if scale == "log10"
            else f"Peak {peak_year}: {peak_killed:,} killed"
        )
        ax.annotate(
            peak_text,
            xy=(peak_year, peak_y),
            xytext=(dx, 14),
            textcoords="offset points",
            ha=ha,
            va="bottom",
            fontsize=8.8,
            fontweight="bold",
            color="#991B1B",
            bbox={
                "boxstyle": "round,pad=0.32",
                "facecolor": "#FEF2F2",
                "edgecolor": "#FECACA",
                "linewidth": 0.9,
            },
            arrowprops={
                "arrowstyle": "->",
                "color": "#B91C1C",
                "lw": 1.1,
                "connectionstyle": "arc3,rad=0.12",
            },
            zorder=6,
        )

        # Axis labels & titles
        ax.set_xlabel("Year", fontsize=10.5, fontweight="bold", labelpad=9, color="#334155")
        ax.set_ylabel(y_label, fontsize=10.5, fontweight="bold", labelpad=10, color="#334155")
        ax.tick_params(axis="both", which="major", labelsize=9.2)

        type_suffix = "" if filter_label == "All" else f" — {filter_label}"
        fig.suptitle(
            f"{country}{type_suffix}: Disaster Fatalities by Year",
            x=0.06,
            y=0.965,
            ha="left",
            fontsize=14.5,
            fontweight="bold",
            color="#0F172A",
        )
        ax.set_title(
            f"{scale_subtitle}  ·  {min_yr}–{max_yr}  ·  Total: {summary['total_killed']:,} across {summary['years_with_fatalities']} fatal year(s)",
            loc="left",
            pad=12,
            fontsize=9.5,
            color="#64748B",
        )

        if show_trend and len(years) >= 4:
            leg = ax.legend(
                loc="upper left" if peak_year > mid_yr else "upper right",
                frameon=True,
                facecolor="#F8FAFC",
                edgecolor="#E2E8F0",
                fontsize=8.8,
            )
            leg.set_zorder(7)

        # Subtle source caption footer
        fig.text(
            0.06,
            0.02,
            "Source: Remdat.json (EM-DAT Historical Disaster Records) · Generated server-side with Matplotlib, Seaborn & Pillow",
            fontsize=8.0,
            color=muted_slate,
            alpha=0.85,
        )

        fig.subplots_adjust(left=0.105, right=0.965, top=0.84, bottom=0.14)

        buf = io.BytesIO()
        fig.savefig(buf, format="png", dpi=dpi)
        raw_png = buf.getvalue()

    return _postprocess_with_pillow(raw_png)
