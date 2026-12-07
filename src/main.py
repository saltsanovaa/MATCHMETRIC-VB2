from pathlib import Path
import sys
from flask import Flask

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.models.database import init_db
from src.routes import register_routes

app = Flask(
    __name__,
    template_folder=str(PROJECT_ROOT / 'templates'),
    static_folder=str(PROJECT_ROOT / 'static'),
)
app.secret_key = 'volleydata-local'
register_routes(app)

if __name__ == '__main__':
    init_db()
    print('VOLLEYDATA v0.3 - modular source')
    app.run(host='127.0.0.1', port=5000, debug=False)
