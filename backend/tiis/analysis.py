"""Deterministic explanation engine. Not generative AI; avoids invented claims."""
def describe(result:dict)->dict:
    if not result.get('feasible'):
        errors=result.get('violations',[])
        return {'engine':'Rule-based technical analysis (AI provider not configured)',
                'summary':'Skenario belum memenuhi seluruh batas operasi.',
                'findings':[v['reason'] for v in errors[:5]],
                'recommendations':['Periksa kombinasi ON/OFF, batas PLR, minimum evaporator flow dan kemampuan pompa/tower.']}
    points=[p for p in result.get('points',[]) if p['feasible'] and p.get('load_tr',0)>0]
    if not points:return {'engine':'Rule-based technical analysis','summary':'Plant tidak memiliki cooling load aktif.','findings':[],'recommendations':[]}
    p=points[0]
    f=[f'{len(p["chillers"])} chiller aktif untuk beban {p["load_tr"]:,.0f} TR.',
       f'Plant diperkirakan membutuhkan {p["total_kw"]:,.1f} kW ({p["kw_per_tr"]:.3f} kW/TR).',
       f'Setpoint CHWS {p["chws_setpoint_c"]:.1f} °C; condenser entering water {p["cw_entering_c"]:.1f} °C.']
    if p['hydronic'].get('critical_branch'):
        f.append(f'Cabang kritis hidronik: {p["hydronic"]["critical_branch"]}, perkiraan kebutuhan DP {p["hydronic"]["required_dp_kpa"]:.1f} kPa.')
    rec=['Bandingkan terhadap skenario baseline pada kondisi beban dan cuaca yang sama.',
         'Ganti seluruh performance curve sintetis dengan data pabrikan sebelum menarik kesimpulan engineering.']
    return {'engine':'Rule-based technical analysis (LLM optional; not connected)',
            'summary':'Simulasi berhasil dengan model estimasi. Hasil memerlukan validasi teknik.',
            'findings':f,'recommendations':rec}
