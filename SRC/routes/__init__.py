from .dashboard import dashboard_bp
from .teams import teams_bp
from .players import players_bp
from .pages import pages_bp

def register_routes(app):
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(teams_bp)
    app.register_blueprint(players_bp)
    app.register_blueprint(pages_bp)
