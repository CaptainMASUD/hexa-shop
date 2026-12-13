# Option 1: Running from hexa-ai directory (Recommended)
cd hexa-ai
.\.venv\Scripts\activate
pip install -r requirements.txt
python run.py

# Option 2: Running from project root without leaving root
.\hexa-ai\.venv\Scripts\python.exe hexa-ai\run.py

# Production (multiple workers, no reload)
# Set APP_ENV=production, APP_RELOAD=false, TRUST_PROXY_HEADERS=true (if behind Nginx/Cloudflare),
# and matching INTERNAL_API_SECRET <-> server AI_SERVICE_SECRET
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
