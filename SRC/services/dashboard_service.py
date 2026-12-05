from src.models.database import connect

def get_dashboard_counts():
    with connect() as conn:
        return {
            'teams': conn.execute('SELECT COUNT(*) FROM teams').fetchone()[0],
            'players': conn.execute('SELECT COUNT(*) FROM players').fetchone()[0],
            'matches': conn.execute('SELECT COUNT(*) FROM matches').fetchone()[0],
        }
