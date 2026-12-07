from flask import Blueprint, render_template, abort

pages_bp = Blueprint('pages', __name__)

@pages_bp.get('/<section>')
def other_pages(section):
    info = {
        'matches': ('Matches', 'Pengelolaan pertandingan menjadi tahap pengembangan berikutnya.'),
        'scouting': ('Live Scouting', 'Pencatatan statistik langsung akan dibangun setelah database dasar.'),
        'analysis': ('Match Analysis', 'Analisis statistik akan dikembangkan pada tahap berikutnya.'),
        'reports': ('Reports', 'Laporan dan ekspor data akan dikembangkan pada tahap berikutnya.'),
    }
    if section not in info:
        abort(404)
    return render_template('coming_soon.html', title=info[section][0], description=info[section][1])
