# TIIS Engineering Model: gap validasi dan roadmap

## 1. Apa yang sudah berjalan

- Simulasi steady-state untuk water-cooled chiller plant dengan beberapa chiller dan pompa.
- Iterasi kombinasi chiller ON/OFF (menghormati forced ON/OFF, min PLR dan max PLR).
- Dispatch beban dengan constrained SLSQP dan pemeriksaan daya semua peralatan.
- Model pengaruh CHWS terhadap daya chiller dan batas temperatur terminal.
- Kurva pompa dengan speed scaling, fixed-speed throttling estimate, VSD/fixed starter.
- Darcy-Weisbach per cabang dan identifikasi critical branch.
- Model cooling tower fan staging dan speed yang memperkirakan temperatur entering condenser water.
- Akumulasi energi untuk load profile dan analisis skenario.

## 2. Persamaan dasar

Cooling load: `Q_kW = TR × 3.51685284 = rho × cp × (flow_m3h / 3600) × deltaT`.

Branch ΔP: `(f × L/D + ΣK) × rho × v²/2 + DP_equipment`.

Pump power: `rho × g × flow_m3s × head_m / (eta_pump × eta_motor × eta_vsd)`.

Plant power: `ΣP_chiller + ΣP_CHWP + ΣP_CWP + ΣP_CT`.

TIIS optimizer membatasi setpoint dalam equipment / scenario limits dan menyajikan status infeasibility bila solusi tidak ditemukan. Kurva chiller saat ini polinomial estimasi, tidak diklaim data YORK, AHRI, maupun ASHRAE.

## 3. Batas ilmiah/teknis sebelum produksi

1. Ganti synthetic chiller curve dengan manufacturer selection + capacity modifiers, EIR-temp, EIR-PLR. Interpolasi multi-dimensi dan disiplin extrapolation.
2. Pisahkan model primary constant flow, variable primary dan primary-secondary dengan hydraulic graph nodal solver (pressure continuity, mass balance, mixing, decoupler).
3. Perkirakan tekanan pada control valve 2-way/3-way/PICV secara iteratif dengan pressure-dependent valve characteristic, bukan nominal Kvs saja.
4. Kalibrasi pump H-Q + efficiency vs speed dengan batas NPSH, minimum continuous stable flow, motor limit, parallel pumping dan cavitation constraints.
5. Tambahkan cooling tower rating berdasarkan WB, fan speed, CWR/CWS, serta staged fan cycling pada fixed-speed tower.
6. Model coil/terminal capacities dan reset CHWS yang menjamin supply air temperature / dehumidification.
7. Transien: min run/off time, anti-recycle, ramp rate, status sebelumnya, thermal time constants, startup penalty.
8. Optimization: solver performance benchmarking, repeatable global vs local certificates, model discrepancy quantification.
9. Compare with vendor manufacturer data, independent hand calc, commissioning data, and measured energy. Record validation statistics per load/temperature domain.
10. Project auditable: retain model version, curve source, input checksum, solver version, tolerances, warnings and feasibility reason.

## 4. Pekerjaan Frontend / UI berikutnya

- Hubungkan node-and-edge React Flow ke solver graf dengan typed ports CHW/CW/air & stream mixing. Sekarang lokasi & garis adalah editor visual saja.
- Tambahkan template plant: constant primary, variable primary, primary-secondary, heat recovery, multiple cooling towers.
- Multi-dimensional curve digitization PDF/JPG dengan review manusia.
- Approval/review workflows & multitenant isolation.
- Background jobs (Celery + Redis) untuk profil tahunan.
- Unit test dan end-to-end test frontend setelah npm modules terpasang.
- PDF multi-halaman engineering dengan diagram, kurva H-Q, validation report dan audit trail.

## 5. Skenario validasi wajib

- Chiller 1 capped 75% + chiller 2 100% + chiller 3 OFF pada 900 TR harus infeasible.
- Fan DOL/soft-starter tidak boleh mendapatkan rekomendasi speed 70%; ON/OFF saja.
- Increasing flow increases pipe ΔP at fixed diameter.
- CHWS reset tidak boleh melebihi terminal limit.
- No curve data: declare model estimated.
- Zero load returns zero energy and no false COP.
- No feasible solution returns reason, not fabricated optimum.

## 6. Sumber rujukan untuk implementasi tervalidasi

ASHRAE Handbook (Central Cooling and Heating Plants; Hydronic System Design), ASHRAE Guideline 36 (sesuai konfigurasi), AHRI 550/590 dan AHRI 551/591 (rating), EnergyPlus Engineering Reference (chiller/pump/tower models) dan data pabrikan khusus setiap unit. Dokumen-dokumen tersebut adalah acuan riset/desain. MVP saat ini bukan implementasi normatif lengkap.
