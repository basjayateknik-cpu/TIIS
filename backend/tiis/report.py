"""Executive & engineering PDF/CSV exports matching TIIS visual design."""
from io import BytesIO, StringIO
from xml.sax.saxutils import escape
import csv
from pathlib import Path
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer, PageBreak
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.graphics.shapes import Drawing, String, Rect
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.charts.lineplots import LinePlot


def _bar_chart_drawing(title: str, labels: list[str], values: list[float], bar_colors: list, width_mm: float = 95, height_mm: float = 48) -> Drawing:
    w = width_mm * mm
    h = height_mm * mm
    d = Drawing(w, h)
    d.add(Rect(0, 0, w, h, rx=4, ry=4, fillColor=colors.white, strokeColor=colors.HexColor('#dce5f0'), strokeWidth=0.6))
    d.add(String(4 * mm, h - 5.5 * mm, title, fontName='Helvetica-Bold', fontSize=8.5, fillColor=colors.HexColor('#0b2554')))
    chart = VerticalBarChart()
    chart.x = 13 * mm
    chart.y = 8 * mm
    chart.width = w - 18 * mm
    chart.height = h - 18 * mm
    chart.data = [values]
    chart.categoryAxis.categoryNames = labels
    chart.categoryAxis.labels.fontName = 'Helvetica'
    chart.categoryAxis.labels.fontSize = 7
    chart.valueAxis.valueMin = 0
    max_val = max(values) if values else 1.0
    chart.valueAxis.valueMax = max(1.0, max_val * 1.22)
    chart.valueAxis.labels.fontName = 'Helvetica'
    chart.valueAxis.labels.fontSize = 6.5
    chart.bars[0].strokeColor = None
    for idx, col in enumerate(bar_colors):
        chart.bars[(0, idx)].fillColor = col
    d.add(chart)
    return d


def _eff_curve_drawing(base_eff: float, opt_eff: float, load_pct: float, width_mm: float = 95, height_mm: float = 48) -> Drawing:
    w = width_mm * mm
    h = height_mm * mm
    d = Drawing(w, h)
    d.add(Rect(0, 0, w, h, rx=4, ry=4, fillColor=colors.white, strokeColor=colors.HexColor('#dce5f0'), strokeWidth=0.6))
    d.add(String(4 * mm, h - 5.5 * mm, 'Existing vs. Optimized Performance (kW/TR)', fontName='Helvetica-Bold', fontSize=8.5, fillColor=colors.HexColor('#0b2554')))
    lp = LinePlot()
    lp.x = 13 * mm
    lp.y = 8 * mm
    lp.width = w - 18 * mm
    lp.height = h - 18 * mm
    xs = [20, 40, 60, 80, 100]
    b_pts = [(x, round(base_eff * (1 + ((65 - x) / 100) ** 2 * 0.45), 3)) for x in xs]
    o_pts = [(x, round(opt_eff * (1 + ((65 - x) / 100) ** 2 * 0.40), 3)) for x in xs]
    lp.data = [b_pts, o_pts]
    lp.lines[0].strokeColor = colors.HexColor('#94a3b8')
    lp.lines[0].strokeWidth = 1.6
    lp.lines[0].strokeDashArray = [3, 2]
    lp.lines[1].strokeColor = colors.HexColor('#0d6efd')
    lp.lines[1].strokeWidth = 2.0
    lp.xValueAxis.valueMin = 20
    lp.xValueAxis.valueMax = 100
    lp.xValueAxis.labels.fontSize = 6.5
    lp.yValueAxis.valueMin = 0.3
    lp.yValueAxis.valueMax = max(1.0, max(p[1] for p in b_pts) * 1.15)
    lp.yValueAxis.labels.fontSize = 6.5
    d.add(lp)
    d.add(String(w - 36 * mm, h - 11 * mm, f'Base: {base_eff:.2f}', fontName='Helvetica', fontSize=6.5, fillColor=colors.HexColor('#64748b')))
    d.add(String(w - 36 * mm, h - 15 * mm, f'Opt: {opt_eff:.2f}', fontName='Helvetica-Bold', fontSize=6.5, fillColor=colors.HexColor('#0d6efd')))
    return d


def pdf_report(result: dict, analysis: dict, baseline: dict | None = None) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        rightMargin=14 * mm,
        leftMargin=14 * mm,
        topMargin=36 * mm,
        bottomMargin=13 * mm,
    )
    styles = getSampleStyleSheet()
    small = ParagraphStyle('Small', parent=styles['BodyText'], fontSize=8, leading=11, textColor=colors.HexColor('#1e3a5f'))
    small_bold = ParagraphStyle('SmallBold', parent=small, fontName='Helvetica-Bold')
    kpi_val = ParagraphStyle('KpiVal', parent=styles['BodyText'], fontName='Helvetica-Bold', fontSize=13, leading=15, textColor=colors.HexColor('#071d43'))
    kpi_lbl = ParagraphStyle('KpiLbl', parent=styles['BodyText'], fontSize=7.5, leading=9, textColor=colors.HexColor('#475569'))
    kpi_sub = ParagraphStyle('KpiSub', parent=styles['BodyText'], fontName='Helvetica-Bold', fontSize=7.5, leading=9, textColor=colors.HexColor('#15803d'))

    navy = colors.HexColor('#071d43')
    blue = colors.HexColor('#0d6efd')
    teal = colors.HexColor('#14b8a6')
    orange = colors.HexColor('#f97316')
    slate = colors.HexColor('#94a3b8')

    story = []
    plant_name = escape(str(result.get('plant_name', 'Chiller Plant')))
    sc_name = escape(str(result.get('scenario_name', 'Simulation')))
    model_quality = escape(str(result.get('model_quality', 'DEMONSTRATION / NOT VALIDATED')))

    # Page 1: Executive Summary & Energy Saving Report
    story.append(Paragraph('Executive Summary &amp; Energy Saving Report', styles['Title']))
    story.append(
        Paragraph(
            f'<b>Project:</b> {plant_name} &nbsp;|&nbsp; <b>Scenario:</b> {sc_name} &nbsp;|&nbsp; <b>Status:</b> {model_quality}',
            small,
        )
    )
    story.append(Spacer(1, 5))

    b_kwh = float(baseline.get('energy_kwh') or 0) if (baseline and baseline.get('feasible')) else float(result.get('energy_kwh') or 0)
    c_kwh = float(result.get('energy_kwh') or 0)
    d_kwh = max(0.0, b_kwh - c_kwh)
    pct_kwh = (d_kwh / b_kwh * 100.0) if b_kwh > 0 else 0.0

    b_cost = float(baseline.get('cost_idr') or 0) if (baseline and baseline.get('feasible')) else float(result.get('cost_idr') or 0)
    c_cost = float(result.get('cost_idr') or 0)
    d_cost = max(0.0, b_cost - c_cost)
    pct_cost = (d_cost / b_cost * 100.0) if b_cost > 0 else 0.0

    pts = result.get('points') or []
    period_hours = max(1e-6, len(pts) * float(result.get('interval_hours', 1.0) or 1.0))
    ann_scale = 8760.0 / period_hours
    ann_kwh = d_kwh * ann_scale
    ann_cost = d_cost * ann_scale

    b_eff = float(baseline.get('weighted_kw_per_tr') or 0) if (baseline and baseline.get('feasible')) else float(result.get('weighted_kw_per_tr') or 0)
    c_eff = float(result.get('weighted_kw_per_tr') or 0)
    eff_pct = ((c_eff - b_eff) / b_eff * 100.0) if b_eff > 0 else 0.0

    # 4 Executive KPI Cards
    kpi_cards = [[
        [Paragraph('Energy Savings (Annualized*)', kpi_lbl), Paragraph(f'{ann_kwh:,.0f} kWh/yr', kpi_val), Paragraph(f'▼ {pct_kwh:.1f}% vs. Baseline ({d_kwh:,.1f} kWh/period)', kpi_sub)],
        [Paragraph('Annual Cost Savings (IDR)', kpi_lbl), Paragraph(f'IDR {ann_cost:,.0f}', kpi_val), Paragraph(f'▼ {pct_cost:.1f}% vs. Baseline (IDR {d_cost:,.0f}/period)', kpi_sub)],
        [Paragraph('Optimized Plant Efficiency', kpi_lbl), Paragraph(f'{c_eff:.3f} kW/TR' if c_eff else '—', kpi_val), Paragraph(f'{eff_pct:+.1f}% vs. Baseline ({b_eff:.3f})' if b_eff else 'Steady-state', kpi_sub)],
        [Paragraph('Simulated Period Energy', kpi_lbl), Paragraph(f'{c_kwh:,.1f} kWh', kpi_val), Paragraph(f'Cost: IDR {c_cost:,.0f} ({result.get("tariff_mode", "flat").upper()})', kpi_sub)],
    ]]
    kpi_tbl = Table(kpi_cards, colWidths=[66 * mm, 66 * mm, 66 * mm, 66 * mm])
    kpi_tbl.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('BACKGROUND', (0, 0), (0, 0), colors.HexColor('#f0fdf4')),
        ('BACKGROUND', (1, 0), (1, 0), colors.HexColor('#eff6ff')),
        ('BACKGROUND', (2, 0), (2, 0), colors.HexColor('#fffbeb')),
        ('BACKGROUND', (3, 0), (3, 0), colors.HexColor('#f8fafc')),
        ('PADDING', (0, 0), (-1, -1), 7),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(kpi_tbl)
    story.append(Spacer(1, 6))

    # Key Findings & Recommended Actions (2 Columns)
    findings_list = analysis.get('findings', [])[:4] or ['Simulation completed within operating constraints.']
    recs_list = analysis.get('recommendations', [])[:4] or ['Review staging and CHWS reset strategy with plant operator.']
    f_cell = [Paragraph('<b>Key Findings</b>', small_bold)] + [Paragraph(f'• {escape(str(x))}', small) for x in findings_list]
    r_cell = [Paragraph('<b>Recommended Actions</b>', small_bold)] + [Paragraph(f'{idx}. {escape(str(x))}', small) for idx, x in enumerate(recs_list, 1)]
    fr_tbl = Table([[f_cell, r_cell]], colWidths=[132 * mm, 132 * mm])
    fr_tbl.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.4, colors.HexColor('#cbd5e1')),
        ('INNERGRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#cbd5e1')),
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fbff')),
        ('PADDING', (0, 0), (-1, -1), 7),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(fr_tbl)
    story.append(Spacer(1, 6))

    # Bottom 3 Columns: Performance Curve, Energy Comparison Bar, Management Conclusion
    eff_chart = _eff_curve_drawing(b_eff or 0.74, c_eff or 0.60, 76.0, width_mm=86, height_mm=46)
    comp_chart = _bar_chart_drawing('Period Energy Comparison (kWh)', ['Baseline', 'Proposed'], [b_kwh, c_kwh], [slate, blue], width_mm=86, height_mm=46)
    concl_cell = [
        Paragraph('<b>Management Conclusion</b>', ParagraphStyle('ConcH', parent=small_bold, textColor=colors.white, backColor=navy, leading=14)),
        Spacer(1, 3),
        Paragraph(
            f'Optimasi TIIS menghasilkan potensi penghematan <b>{pct_kwh:.1f}%</b> ({ann_kwh:,.0f} kWh/yr atau <b>IDR {ann_cost:,.0f}/yr</b>) dengan efisiensi rata-rata <b>{c_eff:.3f} kW/TR</b>.',
            small,
        ),
        Spacer(1, 3),
        Paragraph('<i>*Proyeksi tahunan merupakan ekstrapolasi linear (8,760 h/yr) dari profil simulasi.</i>', ParagraphStyle('Tiny', parent=small, fontSize=6.8, textColor=colors.HexColor('#64748b'))),
    ]
    bot_tbl = Table([[eff_chart, comp_chart, concl_cell]], colWidths=[89 * mm, 89 * mm, 86 * mm])
    bot_tbl.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('BOX', (2, 0), (2, 0), 0.5, colors.HexColor('#cbd5e1')),
        ('BACKGROUND', (2, 0), (2, 0), colors.HexColor('#f0fdf4')),
        ('PADDING', (0, 0), (1, 0), 1),
        ('PADDING', (2, 0), (2, 0), 6),
    ]))
    story.append(bot_tbl)

    # Page 2: Detailed Engineering Operating Points & Breakdown
    story.append(PageBreak())
    story.append(Paragraph('Engineering Simulation Details &amp; Operating Points', styles['Heading2']))
    if result.get('tariff_mode') == 'tou':
        story.append(
            Paragraph(
                f'<b>TOU Tariff Breakdown:</b> WBP (17:00–22:00): {result.get("wbp_kwh", 0):,.1f} kWh (IDR {result.get("wbp_cost_idr", 0):,.0f}) &nbsp;|&nbsp; LWBP (22:00–17:00): {result.get("lwbp_kwh", 0):,.1f} kWh (IDR {result.get("lwbp_cost_idr", 0):,.0f})',
                small,
            )
        )
        story.append(Spacer(1, 4))

    table = [['Step', 'Load (TR)', 'Total (kW)', 'kW/TR', 'CHWS (C)', 'Chillers (PLR %)', 'Pumps & Towers', 'State']]
    for i, p in enumerate(pts[:100], 1):
        if p.get('feasible'):
            ch_list = p.get('chillers') or []
            ch_str = ', '.join(f"{v['id']} ({v.get('plr_pct', 0):.0f}%)" for v in ch_list) if ch_list else 'OFF'
            chwp = p.get('chw_pumps') or []
            cwp = p.get('cw_pumps') or []
            tws = p.get('towers') or []
            aux_parts = []
            if chwp:
                aux_parts.append(f"CHWP {len(chwp)}x ({chwp[0].get('frequency_hz', 50)}Hz)")
            if cwp:
                aux_parts.append(f"CWP {len(cwp)}x")
            if tws:
                aux_parts.append(f"CT {len(tws)}x ({tws[0].get('fan_speed_pct', 100)}%)")
            aux_str = ' · '.join(aux_parts) if aux_parts else 'OFF'
        else:
            ch_str = '–'
            aux_str = '–'
        kw_tr = p.get('kw_per_tr')
        table.append([
            str(i),
            str(p.get('load_tr', '')),
            str(p.get('total_kw', '–')),
            str(kw_tr) if kw_tr is not None else '–',
            str(p.get('chws_setpoint_c', '–')),
            ch_str,
            aux_str,
            'OK' if p.get('feasible') else 'INFEASIBLE',
        ])
    tbl = Table(table, repeatRows=1, colWidths=[12 * mm, 22 * mm, 22 * mm, 20 * mm, 20 * mm, 76 * mm, 70 * mm, 22 * mm])
    tbl.setStyle(
        TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), navy),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 0.25, colors.HexColor('#cbd5e1')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fbff')]),
            ('FONTSIZE', (0, 0), (-1, -1), 7.8),
            ('PADDING', (0, 0), (-1, -1), 4.5),
        ])
    )
    story.append(tbl)
    story.append(Spacer(1, 6))

    first_warnings = (pts[0] if pts else {}).get('warnings') or []
    if first_warnings:
        story.append(Paragraph('Model Assumptions &amp; Warnings', styles['Heading3']))
        for w in first_warnings[:6]:
            story.append(Paragraph('• ' + escape(str(w)), small))

    def footer(canvas, doc):
        canvas.saveState()
        page_w, page_h = landscape(A4)
        canvas.setFillColor(navy)
        canvas.rect(0, page_h - 32 * mm, page_w, 32 * mm, fill=1, stroke=0)
        assets = Path(__file__).parent / 'assets'
        canvas.drawImage(str(assets / 'jaya-teknik-white.png'), 14 * mm, page_h - 27 * mm, width=48 * mm, height=20 * mm, mask='auto', preserveAspectRatio=True, anchor='c')
        canvas.drawImage(str(assets / 'tiis-logo-white-blue.png'), 70 * mm, page_h - 28 * mm, width=42 * mm, height=23 * mm, mask='auto', preserveAspectRatio=True, anchor='c')
        canvas.setFillColor(colors.white)
        canvas.setFont('Helvetica-Bold', 12)
        canvas.drawString(120 * mm, page_h - 14 * mm, 'Tekind Intelligent Integrated System')
        canvas.setFont('Helvetica', 9)
        canvas.drawString(120 * mm, page_h - 21 * mm, 'Chiller Plant Optimization & Simulation Software')
        canvas.setFillColor(navy)
        canvas.setFont('Helvetica', 8)
        canvas.drawString(14 * mm, 9 * mm, f'Jaya Teknik – TIIS Chiller Plant Optimization Report | {plant_name}')
        canvas.drawRightString(283 * mm, 9 * mm, f'Page {doc.page}')
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()


def csv_report(result: dict) -> bytes:
    b = StringIO()
    writer = csv.writer(b)
    writer.writerow(['step', 'load_tr', 'total_kw', 'kw_per_tr', 'chws_c', 'cw_entering_c', 'active_chillers', 'feasible', 'reason'])
    for i, p in enumerate(result.get('points', []), 1):
        writer.writerow([
            i,
            p.get('load_tr'),
            p.get('total_kw'),
            p.get('kw_per_tr'),
            p.get('chws_setpoint_c'),
            p.get('cw_entering_c'),
            '+'.join(c['id'] for c in p.get('chillers', [])),
            p.get('feasible'),
            p.get('reason', ''),
        ])
    return b.getvalue().encode('utf-8-sig')
