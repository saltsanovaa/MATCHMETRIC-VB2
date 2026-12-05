from flask import Blueprint, render_template
from src.services.dashboard_service import get_dashboard_counts

dashboard_bp = Blueprint('dashboard', __name__)

@dashboard_bp.get('/')
def dashboard():
    return render_template('index.html', **get_dashboard_counts())
