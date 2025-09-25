const appContainer = document.getElementById('app-container');
const customAlert = document.getElementById('custom-alert');

let books = [];
let activeCategory = 'All';

// Utility for local user storage
function setCurrentUser(userObj) {
    if (userObj) {
        localStorage.setItem('user', JSON.stringify(userObj));
    } else {
        localStorage.removeItem('user');
    }
}

function getCurrentUser() {
    try {
        return JSON.parse(localStorage.getItem('user'));
    } catch (e) {
        return null;
    }
}

// Pending borrow id (used when clicking Borrow while not logged in)
function setPendingBorrow(id) { localStorage.setItem('pendingBorrow', String(id)); }

function getPendingBorrow() { return localStorage.getItem('pendingBorrow'); }

function clearPendingBorrow() { localStorage.removeItem('pendingBorrow'); }

// Custom alert
function showCustomAlert(message) {
    customAlert.textContent = message;
    customAlert.style.display = 'block';
    setTimeout(() => {
        customAlert.style.display = 'none';
    }, 3000);
}

// Render a single book card (admin vs user view)
function renderBookCard(book, isAdmin, loggedInUser) {
    const isBorrowed = !!book.isBorrowed;
    const coverUrl = book.coverData || "https://placehold.co/400x600/A0AEC0/FFFFFF?text=No+Cover";

    // Determine what actions to show:
    // - If admin: show Remove and also show borrower name if borrowed
    // - If logged-in user who is borrower: show Return button
    // - If logged-in user not borrower and book available: show Borrow button
    // - If public/not-logged-in: show Borrow button that leads to login page when clicked (we implement that in events)

    const showBorrowButton = !isBorrowed;
    const showReturnButton = isBorrowed && loggedInUser && ((book.borrowedBy === loggedInUser.username) || (loggedInUser.role === 'admin'));

    // For public view (not admin) we must NOT show borrower name
    const borrowerDisplay = (isBorrowed && isAdmin) ? `<p class="card-text text-muted fst-italic"><small>Borrowed By: ${escapeHtml(book.borrowedBy)}</small></p>` : (isBorrowed ? `<p class="card-text text-muted fst-italic"><small>On Loan</small></p>` : '');

    let actionsHtml = '';

    if (isAdmin) {
        actionsHtml = `
                    ${borrowerDisplay}
                    <button type="button" class="btn btn-outline-danger btn-sm w-100 btn-remove mt-2 rounded-pill" data-book-id="${book.id}">Remove Book</button>
                `;
    } else {
        if (showReturnButton) {
            actionsHtml = `
                        ${borrowerDisplay}
                        <button type="button" class="btn btn-danger btn-sm w-100 btn-return rounded-pill" data-book-id="${book.id}">Return Book</button>
                    `;
        } else if (isBorrowed) {
            actionsHtml = `${borrowerDisplay}`; // just show "On Loan"
        } else {
            actionsHtml = `<button type="button" class="btn btn-outline-primary btn-sm w-100 btn-borrow rounded-pill" data-book-id="${book.id}">Borrow</button>`;
        }
    }

    return `
                <div class="col d-flex">
                    <div class="book-card card h-100 w-100">
                        <div class="d-flex align-items-center justify-content-center" style="min-height: 250px;">
                            <img src="${escapeHtml(coverUrl)}" class="book-card-cover" alt="Book cover for ${escapeHtml(book.title)}" onerror="this.onerror=null; this.src='https://placehold.co/400x600/A0AEC0/FFFFFF?text=No+Cover';" >
                        </div>
                        <div class="card-body d-flex flex-column">
                            <h5 class="card-title fw-bold">${escapeHtml(book.title)}</h5>
                            <h6 class="card-subtitle mb-2 text-muted">${escapeHtml(book.author)}</h6>
                            <p class="card-text d-flex align-items-center">
                                <span class="badge rounded-pill" style="background-color: var(--secondary-color);">${escapeHtml(book.category)}</span>
                                ${isBorrowed ? '<span class="badge rounded-pill ms-2" style="background-color: var(--danger-color); color: white;">On Loan</span>' : ''}
                            </p>
                            <div class="mt-auto pt-3 d-flex flex-column">
                                ${actionsHtml}
                            </div>
                        </div>
                    </div>
                </div>
            `;
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ---- Login / Signup UI & logic ----
function renderLoginPage(purpose = 'login') {
    const user = getCurrentUser();
    if (user) {
        if (user.role === 'admin') {
            renderAdminDashboard();
        } else {
            renderUserDashboard();
        }
        return;
    }

    appContainer.innerHTML = `
                <!-- Updated Responsive Navbar -->
                <nav class="navbar navbar-expand-lg bg-white shadow-sm rounded-b-3xl">
                    <div class="container-fluid px-4 px-md-5">
                        <a class="navbar-brand fs-4 fw-bold" href="#">Personal Library</a>
                        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarContent" aria-controls="navbarContent" aria-expanded="false" aria-label="Toggle navigation">
                            <span class="navbar-toggler-icon"></span>
                        </button>
                        <div class="collapse navbar-collapse" id="navbarContent">
                            <div class="d-flex w-100 mx-lg-auto my-3 my-lg-0">
                                <!-- No search bar on login page, but keeping the div structure for consistency -->
                            </div>
                        </div>
                    </div>
                </nav>
                <div class="container py-5">
                    <div class="row justify-content-center">
                        <div class="col-md-6 col-lg-5">
                            <div class="card p-4 rounded-4 shadow-lg border-0">
                                <h2 class="card-title text-center fw-bold mb-4">${purpose === 'login' ? 'Login' : 'Sign Up'}</h2>
                                <form id="auth-form">
                                    <div class="mb-3">
                                        <label for="auth-username" class="form-label">Username</label>
                                        <input type="text" class="form-control" id="auth-username" required>
                                    </div>
                                    <div class="mb-3">
                                        <label for="auth-password" class="form-label">Password</label>
                                        <input type="password" class="form-control" id="auth-password" required>
                                    </div>
                                    <div class="d-grid mt-4">
                                        <button type="submit" class="btn btn-primary btn-add rounded-pill">${purpose === 'login' ? 'Login' : 'Sign Up'}</button>
                                    </div>
                                </form>
                                <div class="text-center mt-3">
                                    ${purpose === 'login' ? `<small>Don't have an account? <a href="#" id="switch-to-signup">Sign up</a></small>` : `<small>Already have account? <a href="#" id="switch-to-login">Login</a></small>`}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const authForm = document.getElementById('auth-form');
            authForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const username = document.getElementById('auth-username').value.trim();
                const password = document.getElementById('auth-password').value.trim();

                if (purpose === 'signup') {
                    try {
                        const resp = await fetch('/api/signup', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ username, password })
                        });
                        const result = await resp.json();
                        if (resp.ok) {
                            showCustomAlert('Signup successful. You can now login.');
                            setTimeout(() => renderLoginPage('login'), 800);
                        } else {
                            showCustomAlert(result.error || 'Signup failed.');
                        }
                    } catch (err) {
                        console.error("Signup error:", err);
                        showCustomAlert('Signup failed. Try again.');
                    }
                } else {
                    try {
                        const resp = await fetch('/api/login', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ username, password })
                        });
                        const result = await resp.json();
                        if (resp.ok) {
                            const role = result.role || 'user';
                            setCurrentUser({ username: result.username, role });
                            showCustomAlert('Login successful!');
                            const pending = getPendingBorrow();
                            if (pending && role !== 'admin') {
                                await borrowBookAfterLogin(pending);
                                clearPendingBorrow();
                                renderPublicDashboard();
                                return;
                            }
                            if (role === 'admin') renderAdminDashboard();
                            else renderUserDashboard();
                        } else {
                            showCustomAlert(result.error || 'Login failed.');
                        }
                    } catch (err) {
                        console.error("Login error:", err);
                        showCustomAlert('Login failed. Try again.');
                    }
                }
            });

            const switchToSignup = document.getElementById('switch-to-signup');
            if (switchToSignup) switchToSignup.addEventListener('click', (e) => { e.preventDefault(); renderLoginPage('signup'); });
            const switchToLogin = document.getElementById('switch-to-login');
            if (switchToLogin) switchToLogin.addEventListener('click', (e) => { e.preventDefault(); renderLoginPage('login'); });
        }

        // ---- Public dashboard ----
        function renderPublicDashboard() {
            appContainer.innerHTML = `
                <!-- Updated Responsive Navbar -->
                <nav class="navbar navbar-expand-lg bg-white shadow-sm rounded-b-3xl">
                    <div class="container-fluid px-4 px-md-5">
                        <a class="navbar-brand fs-4 fw-bold" href="#">Personal Library</a>
                        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarContent" aria-controls="navbarContent" aria-expanded="false" aria-label="Toggle navigation">
                            <span class="navbar-toggler-icon"></span>
                        </button>
                        <div class="collapse navbar-collapse" id="navbarContent">
                            <div class="d-flex w-100 mx-lg-auto my-3 my-lg-0">
                                <input class="form-control search-input" type="search" placeholder="Search for books or authors..." id="search-input" aria-label="Search">
                            </div>
                            <ul class="navbar-nav mb-2 mb-lg-0">
                                <li class="nav-item">
                                    <button class="btn btn-primary rounded-pill d-flex align-items-center btn-login" type="button" id="login-btn">
                                        <i class="fa-solid fa-right-to-bracket me-2"></i> Login
                                    </button>
                                </li>
                            </ul>
                        </div>
                    </div>
                </nav>
                <main class="container-fluid py-5 px-4 px-md-5">
                    <h1 class="mb-4 fw-bold text-center text-md-start">My Book Shelf</h1>
                    <div id="category-filter" class="d-flex flex-wrap gap-2 mb-4"></div>
                    <div id="book-list" class="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-4"></div>
                </main>
            `;

            document.getElementById('login-btn').addEventListener('click', () => renderLoginPage('login'));

            const searchInput = document.getElementById('search-input');
            searchInput.addEventListener('input', (e) => {
                const searchTerm = e.target.value.toLowerCase();
                const filteredBooks = books.filter(book =>
                    book.title.toLowerCase().includes(searchTerm) ||
                    book.author.toLowerCase().includes(searchTerm)
                );
                renderBooks(filteredBooks, false);
            });

            fetchBooks(false);
        }

        // ---- User dashboard (after login) ----
        function renderUserDashboard() {
            const user = getCurrentUser();
            if (!user) {
                renderLoginPage('login');
                return;
            }

            appContainer.innerHTML = `
                <!-- Updated Responsive Navbar -->
                <nav class="navbar navbar-expand-lg bg-white shadow-sm rounded-b-3xl">
                    <div class="container-fluid px-4 px-md-5">
                        <a class="navbar-brand fs-4 fw-bold" href="#">Welcome, ${escapeHtml(user.username)}</a>
                        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarContent" aria-controls="navbarContent" aria-expanded="false" aria-label="Toggle navigation">
                            <span class="navbar-toggler-icon"></span>
                        </button>
                        <div class="collapse navbar-collapse" id="navbarContent">
                            <div class="d-flex w-100 mx-lg-auto my-3 my-lg-0">
                                <input class="form-control search-input" type="search" placeholder="Search for books or authors..." id="search-input" aria-label="Search">
                            </div>
                            <ul class="navbar-nav mb-2 mb-lg-0">
                                <li class="nav-item">
                                    <button class="btn btn-primary rounded-pill d-flex align-items-center btn-logout" type="button" id="logout-btn">
                                        <i class="fa-solid fa-right-from-bracket me-2"></i> Logout
                                    </button>
                                </li>
                            </ul>
                        </div>
                    </div>
                </nav>
                <main class="container-fluid py-5 px-4 px-md-5">
                    <h1 class="mb-4 fw-bold text-center text-md-start">Available Books</h1>
                    <div id="category-filter" class="d-flex flex-wrap gap-2 mb-4"></div>
                    <div id="book-list" class="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-4"></div>
                </main>
            `;

            document.getElementById('logout-btn').addEventListener('click', () => {
                setCurrentUser(null);
                showCustomAlert('Logout successful!');
                renderPublicDashboard();
            });

            const searchInput = document.getElementById('search-input');
            searchInput.addEventListener('input', (e) => {
                const searchTerm = e.target.value.toLowerCase();
                const filteredBooks = books.filter(book =>
                    book.title.toLowerCase().includes(searchTerm) ||
                    book.author.toLowerCase().includes(searchTerm)
                );
                renderBooks(filteredBooks, false);
            });

            fetchBooks(false);
        }

        // ---- Admin dashboard ----
        function renderAdminDashboard() {
            const user = getCurrentUser();
            appContainer.innerHTML = `
                <!-- Updated Responsive Navbar -->
                <nav class="navbar navbar-expand-lg bg-white shadow-sm rounded-b-3xl">
                    <div class="container-fluid px-4 px-md-5">
                        <a class="navbar-brand fs-4 fw-bold" href="#">Admin Dashboard</a>
                        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarContent" aria-controls="navbarContent" aria-expanded="false" aria-label="Toggle navigation">
                            <span class="navbar-toggler-icon"></span>
                        </button>
                        <div class="collapse navbar-collapse" id="navbarContent">
                            <div class="d-flex w-100 mx-lg-auto my-3 my-lg-0">
                                <input class="form-control search-input" type="search" placeholder="Search for books or authors..." id="search-input" aria-label="Search">
                            </div>
                            <ul class="navbar-nav flex-column flex-lg-row mb-2 mb-lg-0">
                                <li class="nav-item me-lg-2 mb-2 mb-lg-0">
                                    <button class="btn btn-primary rounded-pill d-flex align-items-center btn-add" type="button" data-bs-toggle="modal" data-bs-target="#addBookModal" id="add-book-btn">
                                        <i class="fa-solid fa-plus me-2"></i> Add Book
                                    </button>
                                </li>
                                <li class="nav-item">
                                    <button class="btn btn-primary rounded-pill d-flex align-items-center btn-logout" type="button" id="logout-btn">
                                        <i class="fa-solid fa-right-from-bracket me-2"></i> Logout
                                    </button>
                                </li>
                            </ul>
                        </div>
                    </div>
                </nav>
                <main class="container-fluid py-5 px-4 px-md-5">
                    <h1 class="mb-4 fw-bold text-center text-md-start">Book Shelf</h1>
                    <div id="category-filter" class="d-flex flex-wrap gap-2 mb-4"></div>
                    <div id="book-list" class="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-4"></div>
                </main>
            `;
            
            const confirmBtn = document.getElementById('confirm-remove-btn');
if (confirmBtn) {
    confirmBtn.addEventListener('click', async (e) => {
        const bookId = e.currentTarget.dataset.bookId;
        await handleRemoveBook(bookId, true);
    });
}

            document.getElementById('logout-btn').addEventListener('click', () => {
                setCurrentUser(null);
                showCustomAlert('Logout successful!');
                renderPublicDashboard();
            });

            const addBookForm = document.getElementById('add-book-form');
            if (addBookForm) {
                addBookForm.addEventListener('submit', async (e) => {
                            e.preventDefault();
                            const fileInput = document.getElementById('book-cover-file');
                            const file = fileInput.files[0];
                            const title = document.getElementById('book-title').value;
                            const author = document.getElementById('book-author').value;
                            const category = document.getElementById('book-category').value;

                            if (!title || !author || !category) {
                                showCustomAlert('Please fill all book fields.');
                                return;
                            }

                            const sendNewBook = async (coverData) => {
                                const newBook = { title, author, category, coverData, isBorrowed: false, borrowedBy: null, borrowedHistory: "[]" };
                                try {
                                    const user = getCurrentUser();
                                    const resp = await fetch('/api/books', {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'X-User': user ? user.username : '',
                                            'X-Role': user ? user.role : ''
                                        },
                                        body: JSON.stringify(newBook)
                                    });
                                    const r = await resp.json();
                                    if (resp.ok) {
                                        fetchBooks(true);
                                        showCustomAlert('Book added successfully!');
                                    } else {
                                        showCustomAlert(r.error || 'Failed to add book.');
                                    }
                                } catch (err) {
                                    console.error("Add book error:", err);
                                    showCustomAlert('Failed to add book.');
                                }
                            };

                            if (file) {
                                const reader = new FileReader();
                                reader.onload = async (event) => {
                                    const base64Data = event.target.result;
                                    await sendNewBook(base64Data);
                                    const modalElement = document.getElementById('addBookModal');
                                    const modalInstance = bootstrap.Modal.getInstance(modalElement);
                                    if (modalInstance) modalInstance.hide();
                                    addBookForm.reset();
                                };
                                reader.readAsDataURL(file);
                            } else {
                                await sendNewBook(null);
                                const modalElement = document.getElementById('addBookModal');
                                const modalInstance = bootstrap.Modal.getInstance(modalElement);
                                if (modalInstance) modalInstance.hide();
                                addBookForm.reset();
                            }
                        });
            }

            

            const searchInput = document.getElementById('search-input');
            searchInput.addEventListener('input', (e) => {
                const searchTerm = e.target.value.toLowerCase();
                const filteredBooks = books.filter(book =>
                    book.title.toLowerCase().includes(searchTerm) ||
                    book.author.toLowerCase().includes(searchTerm)
                );
                renderBooks(filteredBooks, true);
            });

            fetchBooks(true);
        }

        // ---- Fetch books ----
        async function fetchBooks(isAdminOrNot) {
            try {
                const resp = await fetch('/api/books');
                if (!resp.ok) throw new Error('Failed fetching books');
                const data = await resp.json();
                books = data;
                const user = getCurrentUser();
                const isAdmin = user && user.role === 'admin';
                renderCategories(isAdmin);
                renderBooks(null, isAdmin);
            } catch (err) {
                console.error("Fetch books error:", err);
                const bookList = document.getElementById('book-list');
                if (bookList) bookList.innerHTML = `<div class="col-12 text-center text-danger mt-5">Failed to load books. Please try again later.</div>`;
            }
        }

        // ---- Render book list with event bindings ----
        function renderBooks(filteredBooks, isAdmin) {
            const bookListElement = document.getElementById('book-list');
            if (!bookListElement) return;
            bookListElement.innerHTML = '';

            const user = getCurrentUser();
            const loggedInUser = user || null;

            const booksToRender = filteredBooks || books;
            if (booksToRender.length === 0) {
                bookListElement.innerHTML = '<div class="col-12 text-center text-muted mt-5">No books found.</div>';
                return;
            }

            booksToRender.forEach(book => {
                bookListElement.innerHTML += renderBookCard(book, isAdmin, loggedInUser);
            });

            // Attach events
            // Borrow buttons
            document.querySelectorAll('.btn-borrow').forEach(button => {
                button.addEventListener('click', (e) => {
                    const bookId = e.currentTarget.dataset.bookId;
                    const user = getCurrentUser();
                    if (!user) {
                        setPendingBorrow(bookId);
                        renderLoginPage('login');
                        return;
                    }
                    const bookToBorrow = books.find(b => String(b.id) === String(bookId));
                    if (!bookToBorrow) return;
                    const borrowModal = new bootstrap.Modal(document.getElementById('borrowModal'));
                    document.getElementById('borrow-book-title').textContent = `"${bookToBorrow.title}" by ${bookToBorrow.author}`;
                    document.getElementById('borrow-confirm-text').textContent = `Confirm borrowing this book as ${user.username}.`;
                    document.getElementById('borrow-book-form').dataset.bookId = bookId;
                    borrowModal.show();
                });
            });

            // Return buttons
            document.querySelectorAll('.btn-return').forEach(button => {
                button.addEventListener('click', async (e) => {
                    const bookId = e.currentTarget.dataset.bookId;
                    await handleReturnBook(bookId);
                });
            });

            // Remove buttons (admin)
            document.querySelectorAll('.btn-remove').forEach(button => {
                button.addEventListener('click', async (e) => {
                    const bookId = e.currentTarget.dataset.bookId;
                    const bookToRemove = books.find(b => String(b.id) === String(bookId));
                    if (!bookToRemove) return;
                    const removeModal = new bootstrap.Modal(document.getElementById('removeBookModal'));
                    document.getElementById('remove-book-text').textContent = `Are you sure you want to remove "${bookToRemove.title}"?`;
                    document.getElementById('confirm-remove-btn').dataset.bookId = bookId;
                    removeModal.show();
                });
            });
        }

        // ---- Categories ----
        function renderCategories(isAdmin) {
            const categoryFilterElement = document.getElementById('category-filter');
            if (!categoryFilterElement) return;

            const categories = ['All', ...new Set(books.map(book => book.category))];
            categoryFilterElement.innerHTML = categories.map(category => `
                <button type="button" class="btn btn-outline-secondary rounded-pill category-pill ${activeCategory === category ? 'active' : ''}" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>
            `).join('');

            document.querySelectorAll('.category-pill').forEach(button => {
                button.addEventListener('click', (e) => {
                    const category = e.currentTarget.dataset.category;
                    activeCategory = category;
                    const user = getCurrentUser();
                    const isAdmin = user && user.role === 'admin';
                    renderCategories(isAdmin);
                    if (category === 'All') {
                        renderBooks(null, isAdmin);
                    } else {
                        const filteredBooks = books.filter(book => book.category === category);
                        renderBooks(filteredBooks, isAdmin);
                    }
                });
            });
        }

        // ---- Borrow submission ----
        document.getElementById('borrow-book-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const bookId = e.target.dataset.bookId;
            const user = getCurrentUser();
            if (!user) {
                showCustomAlert('Please login to borrow.');
                renderLoginPage('login');
                return;
            }
            try {
                const resp = await fetch(`/api/books/${bookId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-User': user.username,
                        'X-Role': user.role
                    },
                    body: JSON.stringify({
                        isBorrowed: true,
                        date: new Date().toISOString().slice(0, 10)
                    })
                });
                const r = await resp.json();
                if (resp.ok) {
                    showCustomAlert('Book borrowed successfully!');
                    await fetchBooks(false);
                } else {
                    showCustomAlert(r.error || 'Failed to borrow.');
                }
            } catch (err) {
                console.error("Borrow error:", err);
                showCustomAlert('Failed to borrow. Try again.');
            }
            const modalElement = document.getElementById('borrowModal');
            const modalInstance = bootstrap.Modal.getInstance(modalElement);
            if (modalInstance) modalInstance.hide();
            e.target.reset();
        });

        // Used when user logged in after clicking Borrow while unauthenticated
        async function borrowBookAfterLogin(bookId) {
            const user = getCurrentUser();
            if (!user) return;
            try {
                const resp = await fetch(`/api/books/${bookId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-User': user.username,
                        'X-Role': user.role
                    },
                    body: JSON.stringify({
                        isBorrowed: true,
                        date: new Date().toISOString().slice(0, 10)
                    })
                });
                const r = await resp.json();
                if (resp.ok) {
                    showCustomAlert('Book borrowed successfully!');
                    await fetchBooks(false);
                } else {
                    showCustomAlert(r.error || 'Failed to borrow after login.');
                }
            } catch (err) {
                console.error("borrow after login error:", err);
                showCustomAlert('Failed to borrow after login.');
            }
        }

        // ---- Return ----
        async function handleReturnBook(bookId) {
            const user = getCurrentUser();
            if (!user) {
                setPendingBorrow(null);
                renderLoginPage('login');
                return;
            }
            try {
                const resp = await fetch(`/api/books/${bookId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-User': user.username,
                        'X-Role': user.role
                    },
                    body: JSON.stringify({ isBorrowed: false, date: new Date().toISOString().slice(0, 10) })
                });
                const r = await resp.json();
                if (resp.ok) {
                    showCustomAlert('Book returned successfully!');
                    await fetchBooks(false);
                } else {
                    showCustomAlert(r.error || 'Failed to return.');
                }
            } catch (err) {
                console.error("Return error:", err);
                showCustomAlert('Failed to return. Try again.');
            }
        }

        // ---- Remove (admin) ----
        async function handleRemoveBook(bookId) {
            // Note: This function now handles the actual removal after the modal confirmation.
            const user = getCurrentUser();
            const removeModal = new bootstrap.Modal(document.getElementById('removeBookModal'));
            if (!user) {
                showCustomAlert('Please login as admin to remove books.');
                return;
            }
            try {
                const resp = await fetch(`/api/books/${bookId}`, {
                    method: 'DELETE',
                    headers: {
                        'X-User': user ? user.username : '',
                        'X-Role': user ? user.role : ''
                    }
                });
                const r = await resp.json();
                if (resp.ok) {
                    showCustomAlert('Book removed.');
                    await fetchBooks(true);
                } else {
                    showCustomAlert(r.error || 'Failed to remove.');
                }
            } catch (err) {
                console.error("Remove error:", err);
                showCustomAlert('Failed to remove book.');
            } finally {
                 // Close the modal after the operation
                 removeModal.hide();
            }
        }

        // ---- Page load: choose view based on user login state ----
        window.onload = () => {
            const user = getCurrentUser();
            const pending = getPendingBorrow();
            if (user && pending) {
                borrowBookAfterLogin(pending).then(() => {
                    clearPendingBorrow();
                    if (user.role === 'admin') renderAdminDashboard();
                    else renderUserDashboard();
                });
                return;
            }
            if (user) {
                if (user.role === 'admin') renderAdminDashboard();
                else renderUserDashboard();
            } else {
                renderPublicDashboard();
            }
        };