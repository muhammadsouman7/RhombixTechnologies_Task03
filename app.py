from flask import Flask, g, request, jsonify, render_template
import sqlite3
import os
import json
from functools import wraps

app = Flask(__name__)
app.config['DATABASE'] = 'books.db'
app.config['ADMIN_USERNAME'] = 'admin'
app.config['ADMIN_PASSWORD'] = 'password'

def get_db():
    if 'db' not in g:
        g.db = sqlite3.connect(
            app.config['DATABASE'],
            detect_types=sqlite3.PARSE_DECLTYPES
        )
        g.db.row_factory = sqlite3.Row
    return g.db

def close_db(e=None):
    db = g.pop('db', None)
    if db is not None:
        db.close()

def init_db():
    with app.app_context():
        db = get_db()
        cursor = db.cursor()

        # books table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS books (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                author TEXT NOT NULL,
                category TEXT NOT NULL,
                isBorrowed INTEGER NOT NULL DEFAULT 0,
                coverData TEXT,
                borrowedBy TEXT,
                borrowedHistory TEXT NOT NULL DEFAULT '[]'
            )
        """)

        # users table (simple demo users: username, password, role)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user'
            )
        """)

        # Sample books if empty
        cursor.execute("SELECT COUNT(*) FROM books")
        if cursor.fetchone()[0] == 0:
            sample_books = [
                ("Alice in Wonderland", "Lewis Carroll", "Fantasy", 0, "/static/assets/imgs/alice-in-wonderland.png", None, '[]'),
                ("1984", "George Orwell", "Science Fiction", 0, "/static/assets/imgs/1984.jpg", None, '[]'),
                ("Man's Search for Meaning", "Viktor E. Frankl", "Non-Fiction", 0, "/static/assets/imgs/mans-search-for-meaning.jpg", None, '[]'),
                ("A Princess of Mars", "Edgar Rice Burroughs", "Fantasy", 0, "/static/assets/imgs/princess-of-mars.jpg", None, '[]'),
                ("Pride and Prejudice", "Jane Austen", "Fiction", 0, "/static/assets/imgs/pride-and-prejudice.jpg", None, '[]'),
                ("The Adventures of Sherlock Holmes", "Arthur Conan Doyle", "Mystery", 0, "/static/assets/imgs/sherlock-holmes.jpg", None, '[]'),
            ]
            cursor.executemany(
                "INSERT INTO books (title, author, category, isBorrowed, coverData, borrowedBy, borrowedHistory) VALUES (?, ?, ?, ?, ?, ?, ?)",
                sample_books
            )

        db.commit()

# register teardown
app.teardown_appcontext(close_db)

def get_request_user():
    """
    Read X-User and X-Role headers (frontend sets these from localStorage).
    Returns (username, role) or (None, None)
    """
    username = request.headers.get('X-User')
    role = request.headers.get('X-Role')
    if username:
        return username, role or 'user'
    return None, None

def require_admin(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        username, role = get_request_user()
        # allow admin via config too (if matches)
        if (username == app.config['ADMIN_USERNAME'] and role == 'admin') or role == 'admin':
            return func(*args, **kwargs)
        return jsonify({"error": "Admin privileges required"}), 403
    return wrapper

@app.route('/')
def index():
    return render_template('index.html')

# ---------------- User/Auth endpoints ----------------

@app.route('/api/signup', methods=['POST'])
def signup():
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({"error": "username and password required"}), 400

    db = get_db()
    cursor = db.cursor()

    # prevent admin username collision
    if username == app.config['ADMIN_USERNAME']:
        return jsonify({"error": "username not allowed"}), 400

    try:
        cursor.execute("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", (username, password, 'user'))
        db.commit()
        return jsonify({"message": "Signup successful"}), 201
    except sqlite3.IntegrityError:
        return jsonify({"error": "Username already exists"}), 400

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({"error": "username and password required"}), 400

    # Check admin credentials first (config)
    if username == app.config['ADMIN_USERNAME'] and password == app.config['ADMIN_PASSWORD']:
        return jsonify({"message": "Login successful", "username": username, "role": "admin"}), 200

    # Check users table
    db = get_db()
    cursor = db.cursor()
    cursor.execute("SELECT username, password, role FROM users WHERE username = ?", (username,))
    row = cursor.fetchone()
    if row and row['password'] == password:
        return jsonify({"message": "Login successful", "username": row['username'], "role": row['role']}), 200

    return jsonify({"error": "Invalid credentials"}), 401

# ---------------- Books endpoints ----------------

@app.route('/api/books', methods=['GET'])
def get_books():
    db = get_db()
    cursor = db.cursor()
    cursor.execute("SELECT * FROM books")
    rows = cursor.fetchall()
    books = []
    for r in rows:
        book = dict(r)
        # sqlite returns 0/1 for isBorrowed; convert to bool
        book['isBorrowed'] = bool(book.get('isBorrowed', 0))
        books.append(book)
    return jsonify(books), 200

@app.route('/api/books', methods=['POST'])
@require_admin
def add_book():
    db = get_db()
    cursor = db.cursor()
    new_book = request.json or {}

    cursor.execute(
        "INSERT INTO books (title, author, category, coverData, isBorrowed, borrowedBy, borrowedHistory) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            new_book.get('title'),
            new_book.get('author'),
            new_book.get('category'),
            new_book.get('coverData'),
            int(new_book.get('isBorrowed', False)),
            new_book.get('borrowedBy'),
            new_book.get('borrowedHistory', '[]')
        )
    )
    db.commit()
    return jsonify({"message": "Book added successfully!"}), 201

@app.route('/api/books/<int:book_id>', methods=['PUT'])
def update_book(book_id):
    data = request.json or {}
    db = get_db()
    cursor = db.cursor()

    cursor.execute("SELECT * FROM books WHERE id = ?", (book_id,))
    row = cursor.fetchone()
    if not row:
        return jsonify({"error": "Book not found"}), 404

    book = dict(row)
    # incoming intent
    isBorrowed_in = data.get('isBorrowed', None)

    username, role = get_request_user()
    # Borrow flow
    if isBorrowed_in is True:
        # must have a logged in user
        if not username:
            return jsonify({"error": "Authentication required to borrow"}), 401
        if book.get('isBorrowed'):
            return jsonify({"error": "Book already borrowed"}), 400

        borrowedBy = username
        history = json.loads(book.get('borrowedHistory') or "[]")
        history.append({"borrower": borrowedBy, "date": data.get('date') or (json.dumps({}) and "") or "", "action": "Borrowed"})
        # we prefer date from client if provided; else we'll set server-side date below
        cursor.execute("UPDATE books SET isBorrowed = ?, borrowedBy = ?, borrowedHistory = ? WHERE id = ?",
                       (1, borrowedBy, json.dumps(history), book_id))
        db.commit()
        return jsonify({"message": "Book borrowed"}), 200

    # Return flow
    if isBorrowed_in is False:
        # only borrower or admin can return
        if not username:
            return jsonify({"error": "Authentication required to return"}), 401
        is_admin_user = (username == app.config['ADMIN_USERNAME'] or role == 'admin')
        if (book.get('borrowedBy') != username) and not is_admin_user:
            return jsonify({"error": "Only the borrower or admin can return this book"}), 403

        history = json.loads(book.get('borrowedHistory') or "[]")
        history.append({"borrower": book.get('borrowedBy'), "date": data.get('date') or "", "action": "Returned"})
        cursor.execute("UPDATE books SET isBorrowed = ?, borrowedBy = ?, borrowedHistory = ? WHERE id = ?",
                       (0, None, json.dumps(history), book_id))
        db.commit()
        return jsonify({"message": "Book returned"}), 200

    # Generic updates (coverData or borrowedHistory direct set) - only admin
    # protect other updates
    username, role = get_request_user()
    if username == app.config['ADMIN_USERNAME'] or role == 'admin':
        set_clauses = []
        values = []
        if 'coverData' in data:
            set_clauses.append("coverData = ?")
            values.append(data['coverData'])
        if 'borrowedHistory' in data:
            set_clauses.append("borrowedHistory = ?")
            values.append(data['borrowedHistory'])
        if set_clauses:
            query = f"UPDATE books SET {', '.join(set_clauses)} WHERE id = ?"
            values.append(book_id)
            cursor.execute(query, tuple(values))
            db.commit()
            return jsonify({"message": "Book updated by admin"}), 200

    return jsonify({"error": "No valid update provided"}), 400

@app.route('/api/books/<int:book_id>', methods=['DELETE'])
@require_admin
def delete_book(book_id):
    db = get_db()
    cursor = db.cursor()
    cursor.execute("DELETE FROM books WHERE id = ?", (book_id,))
    db.commit()
    if cursor.rowcount == 0:
        return jsonify({"error": "Book not found"}), 404
    return jsonify({"message": "Book deleted successfully!"}), 200

if __name__ == '__main__':
    with app.app_context():
        init_db()
    app.run(debug=True)
