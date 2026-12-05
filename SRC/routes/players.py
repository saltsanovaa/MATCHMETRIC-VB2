from flask import Blueprint, render_template, request, redirect, url_for, flash
from src.models.database import connect

players_bp = Blueprint('players', __name__)

@players_bp.route('/players', methods=['GET', 'POST'])
def players_page():
    if request.method == 'POST':
        try:
            name = request.form.get('name', '').strip()
            if not name:
                raise ValueError
            jersey = int(request.form['jersey_number']) if request.form.get('jersey_number') else None
            team_id = int(request.form['team_id']) if request.form.get('team_id') else None
            with connect() as conn:
                conn.execute('INSERT INTO players(name,jersey_number,position,team_id) VALUES(?,?,?,?)', (name, jersey, request.form.get('position',''), team_id))
            flash('Atlet berhasil ditambahkan.', 'success')
        except ValueError:
            flash('Nama atlet wajib diisi dan nomor punggung harus berupa angka.', 'error')
        return redirect(url_for('players.players_page'))
    with connect() as conn:
        teams = conn.execute('SELECT * FROM teams ORDER BY name').fetchall()
        players = conn.execute('SELECT p.*,t.name team_name,t.category team_category,t.gender team_gender FROM players p LEFT JOIN teams t ON p.team_id=t.id ORDER BY p.name').fetchall()
    return render_template('players.html', players=players, teams=teams)

@players_bp.post('/players/<int:player_id>/edit')
def edit_player(player_id):
    try:
        name = request.form.get('name', '').strip()
        if not name:
            raise ValueError
        jersey = int(request.form['jersey_number']) if request.form.get('jersey_number') else None
        team_id = int(request.form['team_id']) if request.form.get('team_id') else None
        with connect() as conn:
            conn.execute('UPDATE players SET name=?,jersey_number=?,position=?,team_id=? WHERE id=?', (name, jersey, request.form.get('position',''), team_id, player_id))
        flash('Data atlet diperbarui.', 'success')
    except ValueError:
        flash('Periksa nama dan nomor punggung.', 'error')
    return redirect(url_for('players.players_page'))

@players_bp.post('/players/<int:player_id>/delete')
def delete_player(player_id):
    with connect() as conn:
        conn.execute('DELETE FROM players WHERE id=?', (player_id,))
    flash('Data atlet dihapus.', 'success')
    return redirect(url_for('players.players_page'))
