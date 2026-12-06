let booksFirstLoad = true;
let lastBooksRenderKey = null;
// ==================================================
// 1. SUPABASE CONNECTION
// ==================================================
// SUPABASE CONNECTION
const db = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_KEY
);

// ==================================================
// 2. HTML ELEMENTS
// ==================================================
const authForm = document.getElementById("auth-form");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const registerButton = document.getElementById("register-btn");
const logoutButton = document.getElementById("logout-btn");
const authMessage = document.getElementById("auth-message");

const donationForm = document.getElementById("donation-form");
const donationMessage = document.getElementById("donation-message");

const bookList = document.getElementById("book-list");
const searchInput = document.getElementById("search");

const exchangeForm = document.getElementById("exchange-form");
const offeredBookSelect = document.getElementById("offered-book");
const requestedBookSelect = document.getElementById("requested-book");
const exchangeMessage = document.getElementById("exchange-message");
const exchangeRequestsList =
    document.getElementById("exchange-requests-list");


// Borrowing request elements
const incomingBorrowRequestsList =
    document.getElementById("incoming-borrow-requests-list");

const pendingHandoverRequestsList =
    document.getElementById("pending-handover-requests-list");

const incomingReturnRequestsList =
    document.getElementById("incoming-return-requests-list");

const myBorrowedBooksList =
    document.getElementById("my-borrowed-books-list");

let books = [];



// ==================================================
// 3. MESSAGE HELPER
// ==================================================
function showMessage(element, message, isError = false) {
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "red" : "green";
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return characters[character];
    });
}

// ==================================================
// 4. AUTHENTICATION
// ==================================================
async function updateAuthDisplay() {
    const {
        data: { user },
        error
    } = await db.auth.getUser();

    if (error) {
        console.error("Could not get user:", error);
        return null;
    }

    if (authForm) authForm.hidden = Boolean(user);
    if (logoutButton) logoutButton.hidden = !user;
    if (donationForm) donationForm.hidden = !user;

    const emailDisplay =
        document.getElementById("logged-in-email");

    if (emailDisplay) {
        emailDisplay.textContent = user
            ? `Logged in as: ${user.email}`
            : "Not logged in";
    }

    return user;
}

// Register
if (registerButton) {
    registerButton.addEventListener("click", async event => {
        event.preventDefault();

        const email = authEmail?.value.trim();
        const password = authPassword?.value;

        if (!email || !password) {
            showMessage(
                authMessage,
                "Enter your email and password.",
                true
            );
            return;
        }

        const { error } = await db.auth.signUp({
            email,
            password
        });

        if (error) {
            showMessage(authMessage, error.message, true);
        } else {
            showMessage(
                authMessage,
                "Registration successful. Confirm your email if required."
            );
        }
    });
}

// Login
if (authForm) {
    authForm.addEventListener("submit", async event => {
        event.preventDefault();

        const email = authEmail?.value.trim();
        const password = authPassword?.value;

        if (!email || !password) {
            showMessage(
                authMessage,
                "Enter your email and password.",
                true
            );
            return;
        }

        const { error } = await db.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            showMessage(authMessage, error.message, true);
            return;
        }

        showMessage(authMessage, "Login successful.");

        await refreshPageData();
    });
}

// Logout
if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        const { error } = await db.auth.signOut();

        if (error) {
            showMessage(authMessage, error.message, true);
            return;
        }

        showMessage(authMessage, "You have logged out.");

        await refreshPageData();
    });
}

// ==================================================
// 5. DISPLAY BOOKS
// ==================================================


async function displayBooks(bookArray) {
    if (!bookList) return;

    const {
        data: { user }
    } = await db.auth.getUser();

    // Avoid rebuilding the page if nothing has changed
    const renderKey = JSON.stringify({
        userId: user?.id || null,
        books: bookArray || []
    });

    if (renderKey === lastBooksRenderKey) {
        return;
    }

    const fragment = document.createDocumentFragment();

    if (!bookArray || bookArray.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No books found.";
        fragment.appendChild(message);
    } else {
        bookArray.forEach(book => {
            const card = document.createElement("div");
            card.className = "book-card";

            const status = String(book.status || "")
                .trim()
                .toLowerCase();

            card.innerHTML = `
                <h3>${escapeHTML(book.title)}</h3>
                <p><strong>Author:</strong> ${escapeHTML(book.author)}</p>
                <p><strong>Category:</strong> ${escapeHTML(book.category)}</p>
                <p><strong>Condition:</strong> ${escapeHTML(book.condition)}</p>
                <p><strong>Status:</strong> ${escapeHTML(status)}</p>
            `;

            if (status === "available") {
                if (user && book.owner_id === user.id) {
                    const ownBookLabel = document.createElement("button");
                    ownBookLabel.type = "button";
                    ownBookLabel.textContent = "Your Donated Book";
                    ownBookLabel.disabled = true;
                    ownBookLabel.className = "own-book-btn";

                    card.appendChild(ownBookLabel);
                } else {
                    const borrowButton = document.createElement("button");
                    borrowButton.type = "button";
                    borrowButton.textContent = "Borrow";
                    borrowButton.className = "borrow-btn";
                    borrowButton.dataset.bookId = book.book_id;

                    card.appendChild(borrowButton);
                }
            } else if (status === "borrowed") {
                const borrowedButton = document.createElement("button");
                borrowedButton.type = "button";

                borrowedButton.textContent =
                    user && book.borrowed_by === user.id
                        ? "Borrowed by you"
                        : "Currently borrowed";

                borrowedButton.className = "borrowed-btn";
                borrowedButton.disabled = true;

                card.appendChild(borrowedButton);
            }

            // Delete button only for the owner of an available book
            if (
                user &&
                book.owner_id === user.id &&
                status === "available"
            ) {
                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.textContent = "Delete Book";
                deleteButton.className = "delete-book-btn";

                deleteButton.addEventListener("click", async () => {
                    await deleteBook(book.book_id);
                });

                card.appendChild(deleteButton);
            }

            fragment.appendChild(card);
        });
    }

    // Update the page in one operation
    bookList.replaceChildren(fragment);

    lastBooksRenderKey = renderKey;
}



// ==================================================
// 6. LOAD BOOKS
// ==================================================

async function loadBooks() {
    if (!bookList) return;

    // Show loading message only during the first load
    if (booksFirstLoad) {
        bookList.textContent = "Loading books...";
    }

    const { data, error } = await db
        .from("books")
        .select(`
            book_id,
            title,
            author,
            category,
            condition,
            status,
            owner_id,
            borrowed_by
        `)
        .order("title", { ascending: true });

    if (error) {
        console.error("Error loading books:", error);

        if (booksFirstLoad) {
            bookList.textContent = "Could not load books. Please refresh.";
        }

        return;
    }

    books = data || [];

    // First successful load is complete
    booksFirstLoad = false;

    filterBooks();
}


// ==================================================
// 7. SEARCH BOOKS
// ==================================================
function filterBooks() {
    const searchTerm = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const filteredBooks = books.filter(book => {
        const searchableText = [
            book.title,
            book.author,
            book.category
        ].join(" ").toLowerCase();

        return searchableText.includes(searchTerm);
    });

    displayBooks(filteredBooks);
}

if (searchInput) {
    searchInput.addEventListener("input", filterBooks);
}


// ==================================================
// 8. BORROW BOOK - SEND REQUEST TO OWNER
// ==================================================


async function borrowBook(bookId) {
    const { data: { user }, error: authError } =
        await db.auth.getUser();

    if (authError || !user) {
        alert("Please log in to borrow a book.");
        window.location.href = "login.html";
        return;
    }

    // Check whether this user already has an active request
    const { data: existingRequests, error: checkError } =
        await db
            .from("borrow_requests")
            .select("borrow_id, status")
            .eq("book_id", bookId)
            .eq("user_id", user.id)
            .in("status", ["pending", "approved", "borrowed"])
            .limit(1);

    if (checkError) {
        console.error(checkError);
        alert("Unable to check your borrowing requests.");
        return;
    }

    if (existingRequests && existingRequests.length > 0) {
        alert("You already have an active request for this book.");
        return;
    }

    // Send a new borrowing request
    const { error } = await db
        .from("borrow_requests")
        .insert({
            book_id: bookId,
            user_id: user.id,
            status: "pending"
        });

    if (error) {
        console.error("Borrow request error:", error);
        alert("Unable to send borrowing request: " + error.message);
        return;
    }

    alert("Borrowing request sent successfully!");

    await loadBooks();
    await loadOwnerBorrowRequests();
    await loadMyBorrowedBooks();
}



async function loadOwnerBorrowRequests() {

    const sections = [
        incomingBorrowRequestsList,
        pendingHandoverRequestsList,
        incomingReturnRequestsList
    ];

    if (sections.every(section => !section)) return;

    sections.forEach(section => {
        if (section) section.replaceChildren();
    });

    const { data: { user }, error: userError } =
        await db.auth.getUser();

    if (userError || !user) {
        sections.forEach(section => {
            if (section) {
                section.textContent =
                    "Please log in to view requests.";
            }
        });
        return;
    }

    const { data: requests, error } = await db
        .from("borrow_requests")
        .select("*")
        .in("status", ["pending", "approved", "borrowed"])
        .order("request_date", { ascending: false });

    if (error) {
        console.error("Loading owner requests:", error);

        sections.forEach(section => {
            if (section) {
                section.textContent =
                    "Unable to load requests: " + error.message;
            }
        });
        return;
    }

    let borrowCount = 0;
    let handoverCount = 0;
    let returnCount = 0;

    for (const request of requests || []) {

        const { data: book, error: bookError } = await db
            .from("books")
            .select("book_id, title, author, owner_id")
            .eq("book_id", request.book_id)
            .maybeSingle();

        if (bookError || !book || book.owner_id !== user.id) {
            continue;
        }

        const card = document.createElement("div");
        card.className = "request-card";

        const heading = document.createElement("h3");
        heading.textContent = book.title;

        const author = document.createElement("p");
        author.textContent =
            "Author: " + (book.author || "Unknown");

        const status = document.createElement("p");

        card.append(heading, author, status);

        // 1. INCOMING BORROW REQUESTS
        if (request.status === "pending") {

            borrowCount++;
            status.textContent = "Waiting for your approval";

            const button = document.createElement("button");
            button.className = "button";
            button.textContent = "Approve Request";

            button.addEventListener("click", async () => {
                await approveBorrowRequest(request.borrow_id);
            });

            card.appendChild(button);

            incomingBorrowRequestsList.appendChild(card);
        }

        // 2. PENDING HANDOVER CONFIRMATIONS
        else if (request.status === "approved") {

            handoverCount++;
            status.textContent = "Approved - waiting for handover";

            const button = document.createElement("button");
            button.className = "button";
            button.textContent = "Confirm Book Handover";

            button.addEventListener("click", async () => {
                await confirmBorrowHandover(request.borrow_id);
            });

            card.appendChild(button);

            pendingHandoverRequestsList.appendChild(card);
        }

        // 3. INCOMING RETURN REQUESTS
        else if (
            request.status === "borrowed" &&
            request.return_requested_at
        ) {

            returnCount++;
            status.textContent =
                "Borrower has requested to return this book";

            const button = document.createElement("button");
            button.className = "button";
            button.textContent = "Confirm Book Return";

            button.addEventListener("click", async () => {
                await confirmBookReturn(request.borrow_id);
            });

            card.appendChild(button);

            incomingReturnRequestsList.appendChild(card);
        }
    }

    if (borrowCount === 0) {
        incomingBorrowRequestsList.textContent =
            "No incoming borrow requests.";
    }

    if (handoverCount === 0) {
        pendingHandoverRequestsList.textContent =
            "No pending handover confirmations.";
    }

    if (returnCount === 0) {
        incomingReturnRequestsList.textContent =
            "No incoming return requests.";
    }
}



async function approveBorrowRequest(borrowId) {
    const { error } = await db.rpc(
        "owner_approve_borrow_request",
        { p_borrow_id: borrowId }
    );

    if (error) {
        alert("Unable to approve request: " + error.message);
        return;
    }

    alert("Borrowing request approved!");

    await loadOwnerBorrowRequests();
    await loadMyBorrowedBooks();
}


async function confirmBorrowHandover(borrowId) {

    const confirmed = confirm(
        "Confirm that you have handed over this book?"
    );

    if (!confirmed) return;

    console.log("Confirming handover for borrow ID:", borrowId);

    const { data: { user }, error: userError } =
        await db.auth.getUser();

    if (userError || !user) {
        alert("Please log in again.");
        return;
    }

    const { error } = await db.rpc(
        "owner_confirm_borrow_handover",
        {
            p_borrow_id: borrowId
        }
    );

    if (error) {
        console.error("Handover error:", error);
        alert("Unable to confirm handover: " + error.message);
        return;
    }

    alert("Book handover confirmed!");

    await loadOwnerBorrowRequests();
    await loadMyBorrowedBooks();
    await loadBooks();
}


async function confirmBookReturn(borrowId) {
    const confirmed = confirm(
        "Confirm that you have received the returned book?"
    );

    if (!confirmed) return;

    const { error } = await db.rpc(
        "owner_confirm_book_return",
        { p_borrow_id: borrowId }
    );

    if (error) {
        alert("Unable to confirm return: " + error.message);
        return;
    }

    alert("Book return confirmed!");

    await loadOwnerBorrowRequests();
    await loadMyBorrowedBooks();
    await loadBooks();
    await loadExchangeOptions();
}



async function loadMyBorrowedBooks() {
    if (!myBorrowedBooksList) return;

    const { data: { user } } = await db.auth.getUser();

    if (!user) {
        myBorrowedBooksList.innerHTML =
            "<p>Please log in to view your borrowing activity.</p>";
        return;
    }

    const { data: requests, error } = await db
        .from("borrow_requests")
        .select("*")
        .eq("user_id", user.id)
        .in("status", ["pending", "approved", "borrowed"])
        .order("request_date", { ascending: false });

    if (error) {
        console.error("Loading my borrowed books:", error);
        myBorrowedBooksList.innerHTML =
            "<p>Unable to load your borrowing activity.</p>";
        return;
    }

    let html = "";

    for (const request of requests || []) {
        const { data: book, error: bookError } = await db
            .from("books")
            .select("book_id, title, author")
            .eq("book_id", request.book_id)
            .maybeSingle();

        if (bookError || !book) continue;

        let statusText = "";
        let actionButton = "";

        if (request.status === "pending") {
            statusText = "Waiting for owner approval";
        }
        else if (request.status === "approved") {
            statusText = "Approved - waiting for handover";
        }
        else if (request.status === "borrowed") {
            if (request.return_requested_at) {
                statusText = "Return requested - waiting for owner confirmation";
            } else {
                statusText = "Currently borrowed";

                actionButton = `
    <button class="button return-btn"
        onclick="returnBook(${request.borrow_id})">
        Request Return
    </button>
`;
            }
        }

        html += `
            <div class="request-card">
                <h3>${escapeHTML(book.title)}</h3>
                <p>Author: ${escapeHTML(book.author || "Unknown")}</p>
                <p>Status: ${escapeHTML(statusText)}</p>
                ${actionButton}
            </div>
        `;
    }

    myBorrowedBooksList.innerHTML = html ||
        "<p>You have no active borrowing requests.</p>";
}



async function returnBook(bookId) {
    const confirmed = confirm(
        "Do you want to request the return of this book?"
    );

    if (!confirmed) return;

    const { data: { user } } = await db.auth.getUser();

    if (!user) {
        alert("Please log in first.");
        return;
    }

    const { data, error } = await db
        .from("borrow_requests")
        .update({
            return_requested_at: new Date().toISOString()
        })
        .eq("book_id", bookId)
        .eq("user_id", user.id)
        .eq("status", "borrowed")
        .is("return_requested_at", null)
        .select("borrow_id");

    if (error) {
        console.error("Return request error:", error);
        alert("Unable to request return: " + error.message);
        return;
    }

    if (!data || data.length === 0) {
        alert("No active borrowing record found for this book.");
        return;
    }

    alert("Return request sent to the book owner!");

    await loadMyBorrowedBooks();
    await loadOwnerBorrowRequests();
}


// Borrow button listener
if (bookList) {
    bookList.addEventListener("click", async event => {

        const button = event.target.closest(".borrow-btn");

        if (!button) return;

        button.disabled = true;

        await borrowBook(button.dataset.bookId);

        button.disabled = false;
    });
}


// ==================================================
// 9. BORROWER REQUESTS BOOK RETURN
// ==================================================

async function returnBook(borrowId) {

    const {
        data: { user }
    } = await db.auth.getUser();

    if (!user) {
        alert("Please log in first.");
        return;
    }

    const { error } = await db
        .from("borrow_requests")
        .update({
            return_requested_at: new Date().toISOString()
        })
        .eq("borrow_id", borrowId)
        .eq("user_id", user.id)
        .eq("status", "borrowed");

    if (error) {
        alert("Could not request return: " + error.message);
        return;
    }

    alert("Return request sent to the book owner!");

    await loadBorrowRequests();
}

// ==================================================
// 10. DONATE BOOK
// ==================================================
if (donationForm) {
    donationForm.addEventListener("submit", async event => {
        event.preventDefault();

        const {
            data: { user }
        } = await db.auth.getUser();

        if (!user) {
            showMessage(
                donationMessage,
                "Please log in before donating.",
                true
            );
            return;
        }

        const title =
            document.getElementById("donation-title").value.trim();

        const author =
            document.getElementById("donation-author").value.trim();

        const category =
            document.getElementById("donation-category").value;

        const condition =
            document.getElementById("donation-condition").value;

        const isbn =
            document.getElementById("donation-isbn").value.trim() || null;

        if (!title || !author || !category || !condition) {
            showMessage(
                donationMessage,
                "Please fill all required fields.",
                true
            );
            return;
        }

        const { error } = await db
            .from("books")
            .insert({
                title,
                author,
                category,
                condition,
                isbn,
                owner_id: user.id,
                status: "available"
            });

        if (error) {
            console.error("Donation error:", error);
            showMessage(
                donationMessage,
                "Donation failed: " + error.message,
                true
            );
            return;
        }

        showMessage(
            donationMessage,
            "Book donated successfully!"
        );

        donationForm.reset();

        await loadBooks();
        await loadExchangeOptions();
    });
}

// ==================================================
// 11. LOAD EXCHANGE BOOK OPTIONS
// ==================================================
async function loadExchangeOptions() {
    if (!offeredBookSelect || !requestedBookSelect) return;

    offeredBookSelect.replaceChildren();
    requestedBookSelect.replaceChildren();

    offeredBookSelect.add(
        new Option("Select your available book", "")
    );

    requestedBookSelect.add(
        new Option("Select a book to request", "")
    );

    const {
        data: { user },
        error: userError
    } = await db.auth.getUser();

    if (userError || !user) {
        if (exchangeMessage) {
            exchangeMessage.textContent =
                "Please log in to request an exchange.";
        }
        return;
    }

    const { data: availableBooks, error } = await db
        .from("books")
        .select("book_id, title, author, owner_id, status")
        .eq("status", "available")
        .order("title", { ascending: true });

    if (error) {
        console.error("Exchange books error:", error);
        exchangeMessage.textContent =
            "Could not load exchange books: " + error.message;
        return;
    }

    availableBooks.forEach(book => {
        const label =
            `${book.title} — ${book.author || "Unknown author"}`;

        if (book.owner_id === user.id) {
            offeredBookSelect.add(
                new Option(label, book.book_id)
            );
        } else {
            requestedBookSelect.add(
                new Option(label, book.book_id)
            );
        }
    });
}

// ==================================================
// 12. SEND EXCHANGE REQUEST
// ==================================================
if (exchangeForm) {
    exchangeForm.addEventListener("submit", async event => {
        event.preventDefault();

        showMessage(exchangeMessage, "");

        const {
            data: { user },
            error: userError
        } = await db.auth.getUser();

        if (userError || !user) {
            showMessage(
                exchangeMessage,
                "Please log in before sending a request.",
                true
            );
            return;
        }

        const offeredBookId = offeredBookSelect.value;
        const requestedBookId = requestedBookSelect.value;

        if (!offeredBookId || !requestedBookId) {
            showMessage(
                exchangeMessage,
                "Please select both books.",
                true
            );
            return;
        }

        if (offeredBookId === requestedBookId) {
            showMessage(
                exchangeMessage,
                "Choose two different books.",
                true
            );
            return;
        }

        // Verify that the selected books are available
        // and belong to the correct people.
        const { data: selectedBooks, error: checkError } = await db
            .from("books")
            .select("book_id, owner_id, status")
            .in("book_id", [offeredBookId, requestedBookId]);

        if (checkError || !selectedBooks || selectedBooks.length !== 2) {
            showMessage(
                exchangeMessage,
                "Could not verify the selected books.",
                true
            );
            return;
        }

        const offeredBook = selectedBooks.find(
            b => String(b.book_id) === String(offeredBookId)
        );

        const requestedBook = selectedBooks.find(
            b => String(b.book_id) === String(requestedBookId)
        );

        if (
            !offeredBook ||
            !requestedBook ||
            offeredBook.owner_id !== user.id ||
            requestedBook.owner_id === user.id ||
            offeredBook.status !== "available" ||
            requestedBook.status !== "available"
        ) {
            showMessage(
                exchangeMessage,
                "One of the selected books is no longer available.",
                true
            );
            await loadExchangeOptions();
            return;
        }

        const { error } = await db
            .from("exchanges")
            .insert({
                requester_id: user.id,
                offered_book_id: offeredBookId,
                requested_book_id: requestedBookId,
                status: "pending"
            });

        if (error) {
            console.error("Exchange request error:", error);

            showMessage(
                exchangeMessage,
                "Could not send request: " + error.message,
                true
            );
            return;
        }

        showMessage(
            exchangeMessage,
            "Exchange request sent successfully! Waiting for the book owner's response."
        );

        exchangeForm.reset();

        await loadExchangeOptions();
        await loadExchangeRequests();
    });
}

// ==================================================
// 13. DISPLAY EXCHANGE REQUESTS
// ==================================================
async function loadExchangeRequests() {
    if (!exchangeRequestsList) return;

    const {
        data: { user },
        error: userError
    } = await db.auth.getUser();

    if (userError || !user) {
        exchangeRequestsList.textContent =
            "Please log in to view exchange requests.";
        return;
    }

    exchangeRequestsList.textContent = "Loading requests...";

    const { data: requests, error } = await db
        .from("exchanges")
        .select(`
            exchange_id,
            requester_id,
            offered_book_id,
            requested_book_id,
            status,
            created_at
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Exchange request loading error:", error);

        exchangeRequestsList.textContent =
            "Could not load exchange requests: " + error.message;
        return;
    }

    exchangeRequestsList.replaceChildren();

    if (!requests || requests.length === 0) {
        exchangeRequestsList.textContent =
            "No exchange requests yet.";
        return;
    }

    let displayedCount = 0;

    for (const request of requests) {

        const { data: requestBooks, error: booksError } = await db
            .from("books")
            .select("book_id, title, owner_id")
            .in("book_id", [
                request.offered_book_id,
                request.requested_book_id
            ]);

        if (booksError) {
            console.error("Could not load request books:", booksError);
            continue;
        }

        const offeredBook = requestBooks.find(
            book => String(book.book_id) ===
                String(request.offered_book_id)
        );

        const requestedBook = requestBooks.find(
            book => String(book.book_id) ===
                String(request.requested_book_id)
        );

        if (!offeredBook || !requestedBook) continue;

        const isRequester = request.requester_id === user.id;
        const isBookOwner = requestedBook.owner_id === user.id;

        // Only show requests relevant to this logged-in user.
        if (!isRequester && !isBookOwner) continue;

        displayedCount++;

        const card = document.createElement("div");
        card.className = "exchange-request-card";

        const heading = document.createElement("h3");
        heading.textContent = isRequester
            ? "Your Sent Request"
            : "Incoming Exchange Request";

        const offeredDetails = document.createElement("p");
        offeredDetails.textContent =
            `Book offered: ${offeredBook.title}`;

        const requestedDetails = document.createElement("p");
        requestedDetails.textContent =
            `Book requested: ${requestedBook.title}`;

        const status = String(request.status || "pending")
            .toLowerCase();

        const statusMessage = document.createElement("p");
        statusMessage.className = "exchange-status";

        // PERSON A: The person who sent the request.
        if (isRequester) {

            if (status === "pending") {
                statusMessage.textContent =
                    "Your request is pending. Waiting for the book owner to respond.";

            } else if (status === "approved") {
                statusMessage.textContent =
                    `Your exchange request has been ACCEPTED by the owner of "${requestedBook.title}"!`;

            } else if (status === "rejected") {
                statusMessage.textContent =
                    `Your exchange request for "${requestedBook.title}" was DECLINED.`;

            } else {
                statusMessage.textContent =
                    `Request status: ${status}`;
            }

            // PERSON B: The owner of the requested book.
        } else if (isBookOwner) {

            if (status === "pending") {
                statusMessage.textContent =
                    "Someone has requested your book. Please accept or decline this exchange.";

            } else if (status === "accepted") {
                statusMessage.textContent =
                    "You ACCEPTED this exchange request.";

            } else if (status === "declined") {
                statusMessage.textContent =
                    "You DECLINED this exchange request.";

            } else {
                statusMessage.textContent =
                    `Request status: ${status}`;
            }
        }

        card.append(
            heading,
            offeredDetails,
            requestedDetails,
            statusMessage
        );

        // Only Person B can accept or decline.
        if (isBookOwner && status === "pending") {

            const acceptButton =
                document.createElement("button");

            acceptButton.type = "button";
            acceptButton.textContent = "Accept";
            acceptButton.className = "accept-exchange-btn";

            acceptButton.addEventListener("click", () => {
                respondToExchange(
                    request.exchange_id,
                    "approved"
                );
            });

            const declineButton =
                document.createElement("button");

            declineButton.type = "button";
            declineButton.textContent = "Decline";
            declineButton.className = "decline-exchange-btn";

            declineButton.addEventListener("click", () => {
                respondToExchange(
                    request.exchange_id,
                    "rejected"
                );
            });

            card.append(acceptButton, declineButton);
        }

        exchangeRequestsList.appendChild(card);
    }

    if (displayedCount === 0) {
        exchangeRequestsList.textContent =
            "No exchange requests for your account yet.";
    }
}

// ==================================================
// 14. ACCEPT OR DECLINE EXCHANGE REQUEST
// ==================================================


async function respondToExchange(exchangeId, decision) {
    const { data: { user }, error: authError } = await db.auth.getUser();

    if (authError || !user) {
        alert("Please login first.");
        return;
    }

    if (decision === "approved") {
        // Complete the exchange and transfer ownership of both books
        const { error } = await db.rpc("complete_book_exchange", {
            p_exchange_id: exchangeId
        });

        if (error) {
            console.error("Exchange error:", error);
            alert("Could not complete exchange: " + error.message);
            return;
        }

        alert("Exchange completed successfully! Ownership of both books has been transferred.");

    } else if (decision === "rejected") {
        // Reject the exchange request
        const { error } = await db
            .from("exchanges")
            .update({ status: "rejected" })
            .eq("exchange_id", exchangeId)
            .eq("status", "pending");

        if (error) {
            console.error("Rejection error:", error);
            alert("Could not reject request: " + error.message);
            return;
        }

        alert("Exchange request rejected.");
    }

    await loadExchangeRequests();
    await loadBooks();
    await loadExchangeOptions();
}


// ==================================================
// 15. BORROWING REQUESTS AND RETURN MANAGEMENT
// ==================================================

async function loadBorrowRequests() {

    if (!ownerBorrowRequestsList && !myBorrowedBooksList) return;

    const {
        data: { user },
        error: userError
    } = await db.auth.getUser();

    if (userError || !user) {

        if (ownerBorrowRequestsList) {
            ownerBorrowRequestsList.textContent =
                "Please log in to view requests.";
        }

        if (myBorrowedBooksList) {
            myBorrowedBooksList.textContent =
                "Please log in to view borrowed books.";
        }

        return;
    }

    // Load requests visible to this user:
    // own requests and requests for books they own.
    const { data: requests, error } = await db
        .from("borrow_requests")
        .select(`
            borrow_id,
            book_id,
            user_id,
            request_date,
            due_date,
            return_date,
            status,
            return_requested_at
        `)
        .order("request_date", { ascending: false });

    if (error) {
        console.error("Borrow requests error:", error);

        if (ownerBorrowRequestsList) {
            ownerBorrowRequestsList.textContent =
                "Could not load requests: " + error.message;
        }

        if (myBorrowedBooksList) {
            myBorrowedBooksList.textContent =
                "Could not load borrowed books.";
        }

        return;
    }

    if (ownerBorrowRequestsList) {
        ownerBorrowRequestsList.replaceChildren();
    }

    if (myBorrowedBooksList) {
        myBorrowedBooksList.replaceChildren();
    }

    let ownerCount = 0;
    let borrowerCount = 0;

    for (const request of requests || []) {

        const book = books.find(
            b => String(b.book_id) === String(request.book_id)
        );

        if (!book) continue;

        const isOwner = book.owner_id === user.id;
        const isBorrower = request.user_id === user.id;

        // OWNER'S SIDE
        if (isOwner && ownerBorrowRequestsList) {

            ownerCount++;

            const card = document.createElement("div");
            card.className = "exchange-request-card";

            const heading = document.createElement("h3");
            heading.textContent = book.title;

            const status = document.createElement("p");
            status.textContent = "Status: " + request.status;

            card.append(heading, status);

            if (request.status === "pending") {

                const approveButton =
                    document.createElement("button");

                approveButton.textContent = "Approve Request";
                approveButton.className = "accept-exchange-btn";

                approveButton.addEventListener("click", async () => {
                    await ownerBorrowAction(
                        "owner_approve_borrow_request",
                        request.borrow_id
                    );
                });

                card.appendChild(approveButton);

            } else if (request.status === "approved") {

                const handoverButton =
                    document.createElement("button");

                handoverButton.textContent = "Confirm Book Handover";
                handoverButton.className = "accept-exchange-btn";

                handoverButton.addEventListener("click", async () => {
                    await ownerBorrowAction(
                        "owner_confirm_borrow_handover",
                        request.borrow_id
                    );
                });

                card.appendChild(handoverButton);

            } else if (
                request.status === "borrowed" &&
                request.return_requested_at
            ) {

                const returnInfo = document.createElement("p");
                returnInfo.textContent =
                    "Borrower has requested to return this book.";

                const confirmButton =
                    document.createElement("button");

                confirmButton.textContent = "Confirm Return";
                confirmButton.className = "accept-exchange-btn";

                confirmButton.addEventListener("click", async () => {
                    await ownerBorrowAction(
                        "owner_confirm_book_return",
                        request.borrow_id
                    );
                });

                card.append(returnInfo, confirmButton);
            }

            ownerBorrowRequestsList.appendChild(card);
        }


        // BORROWER'S SIDE
        if (isBorrower && myBorrowedBooksList) {

            if (
                !["pending", "approved", "borrowed"].includes(
                    request.status
                )
            ) {
                continue;
            }

            borrowerCount++;

            const card = document.createElement("div");
            card.className = "exchange-request-card";

            const heading = document.createElement("h3");
            heading.textContent = book.title;

            const status = document.createElement("p");
            status.textContent = "Status: " + request.status;

            card.append(heading, status);

            if (request.status === "pending") {

                const info = document.createElement("p");
                info.textContent =
                    "Waiting for the book owner to approve your request.";

                card.appendChild(info);

            } else if (request.status === "approved") {

                const info = document.createElement("p");
                info.textContent =
                    "Your request is approved. Waiting for book handover.";

                card.appendChild(info);

            } else if (request.status === "borrowed") {

                if (request.return_requested_at) {

                    const info = document.createElement("p");
                    info.textContent =
                        "Return requested. Waiting for owner confirmation.";

                    card.appendChild(info);

                } else {

                    const returnButton =
                        document.createElement("button");

                    returnButton.textContent = "Request Return";
                    returnButton.className = "return-btn";

                    returnButton.addEventListener("click", async () => {
                        await returnBook(request.borrow_id);
                    });

                    card.appendChild(returnButton);
                }
            }

            myBorrowedBooksList.appendChild(card);
        }
    }

    if (ownerBorrowRequestsList && ownerCount === 0) {
        ownerBorrowRequestsList.textContent =
            "No borrowing requests for your books.";
    }

    if (myBorrowedBooksList && borrowerCount === 0) {
        myBorrowedBooksList.textContent =
            "You have no active borrowing requests.";
    }
}


// Call the secure Supabase database functions
async function ownerBorrowAction(functionName, borrowId) {

    const allowedFunctions = [
        "owner_approve_borrow_request",
        "owner_confirm_borrow_handover",
        "owner_confirm_book_return"
    ];

    if (!allowedFunctions.includes(functionName)) return;

    const { error } = await db.rpc(functionName, {
        p_borrow_id: borrowId
    });

    if (error) {
        alert("Action failed: " + error.message);
        return;
    }

    alert("Successfully updated!");

    await loadBooks();
    await loadBorrowRequests();
    await loadExchangeOptions();
}

// ==================================================
// 15. REFRESH ALL PAGE DATA
// ==================================================

async function refreshPageData() {
    await updateAuthDisplay();

    await loadBooks();

    // Exchange system
    await loadExchangeOptions();
    await loadExchangeRequests();

    // Borrowing system
    await loadOwnerBorrowRequests();
    await loadMyBorrowedBooks();
}


// ==================================================
// 16. AUTOMATIC EXCHANGE REQUEST REFRESH
// ==================================================

// Refresh exchange requests every 10 seconds.
// This lets Person A see Person B's response.

setInterval(async () => {
    await loadExchangeRequests();
    await loadOwnerBorrowRequests();
    await loadMyBorrowedBooks();
    await loadBooks();
}, 10000);


// ==================================================
// 17. START APPLICATION
// ==================================================
(async function startApp() {
    await refreshPageData();
})();
