# Run TIIS locally. Requires Python 3.11+ and Node.js 20+ installed.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
python -m venv backend\.venv
& "backend\.venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
Start-Process powershell -ArgumentList '-NoExit','-Command',"Set-Location '$PSScriptRoot\backend'; & '.\.venv\Scripts\python.exe' -m uvicorn tiis.api:app --host 127.0.0.1 --port 8000"
Set-Location frontend
npm install --no-audit --no-fund
$env:NEXT_PUBLIC_TIIS_API_URL='http://localhost:8000'
npm run dev
