from flask import Blueprint, render_template, request, redirect, url_for, flash
from src.models.database import connect

teams_bp = Blueprint('teams', __name__)

@teams_bp.route('/teams', methods=['GET', 'POST'])
def teams_page():
    if request.method == 'POST':
        name = request.form.get('name', '').strip()
        if name:
            with connect() as conn:
                conn.execute('INSERT INTO teams(name,category,gender,age_group) VALUES(?,?,?,?)', (name, request.form.get('category',''), request.form.get('gender',''), request.form.get('age_group','')))
            flash('Tim berhasil ditambahkan.', 'success')
        else:
            flash('Nama tim wajib diisi.', 'error')
        return redirect(url_for('teams.teams_page'))
    with connect() as conn:
        rows = conn.execute('SELECT t.*,(SELECT COUNT(*) FROM players p WHERE p.team_id=t.id) player_count FROM teams t ORDER BY t.name').fetchall()
    return render_template('teams.html', teams=rows)

@teams_bp.post('/teams/<int:team_id>/edit')
def edit_team(team_id):
    name = request.form.get('name', '').strip()
    if name:
        with connect() as conn:
            conn.execute('UPDATE teams SET name=?,category=?,gender=?,age_group=? WHERE id=?', (name, request.form.get('category',''), request.form.get('gender',''), request.form.get('age_group',''), team_id))
        flash('Data tim diperbarui.', 'success')
    else:
        flash('Nama tim wajib diisi.', 'error')
    return redirect(url_for('teams.teams_page'))

@teams_bp.post('/teams/<int:team_id>/delete')
def delete_team(team_id):
    with connect() as conn:
        conn.execute('UPDATE players SET team_id=NULL WHERE team_id=?', (team_id,))
        conn.execute('DELETE FROM teams WHERE id=?', (team_id,))
    flash('Tim dihapus. Data atlet tetap tersimpan.', 'success')
    return redirect(url_for('teams.teams_page'))
