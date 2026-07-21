import { useEffect, useState, useCallback } from 'react';
import Navbar from '../components/Navbar';
import FineBadge from '../components/FineBadge';
import api from '../api/axios';

export default function StudentDashboard() {
  const [tab, setTab] = useState('browse');
  const [books, setBooks] = useState([]);
  const [search, setSearch] = useState('');
  const [borrowed, setBorrowed] = useState([]);
  const [returned, setReturned] = useState([]);
  const [totalFine, setTotalFine] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  // ── Loaders ──
  const loadBooks = useCallback(async () => {
    const { data } = await api.get('/books', { params: search ? { search } : {} });
    setBooks(data.books);
  }, [search]);

  const loadMyBorrows = useCallback(async () => {
    const { data } = await api.get('/borrow/my');
    setBorrowed(data.borrowed);
    setReturned(data.returned);
    setTotalFine(data.totalFine);
  }, []);

  useEffect(() => {
    loadBooks();
    loadMyBorrows();
  }, []);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => loadBooks(), 300);
    return () => clearTimeout(t);
  }, [search]);

  // ── Toast helper ──
  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  // ── Borrow a book ──
  async function handleBorrow(bookId) {
    setBusyId(bookId);
    try {
      await api.post(`/borrow/${bookId}`);
      showToast('Book borrowed successfully!');
      await Promise.all([loadBooks(), loadMyBorrows()]);
      setTab('mine');
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not borrow', 'error');
    } finally {
      setBusyId(null);
    }
  }

  // ── Return a book ──
  async function handleReturn(borrowId) {
    setBusyId(borrowId);
    try {
      const { data } = await api.post(`/borrow/${borrowId}/return`);
      const fine = Number(data.borrow.fine_amount);
      showToast(
        fine > 0
          ? `Returned — fine of ₹${fine.toFixed(2)} applied`
          : 'Returned successfully!'
      );
      await Promise.all([loadBooks(), loadMyBorrows()]);
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not return', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const tabs = [
    { key: 'browse', label: 'Browse & Borrow', count: null },
    { key: 'mine', label: 'My Books', count: borrowed.length },
    { key: 'history', label: 'History', count: returned.length },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-lg text-sm font-medium shadow-lg transition-all ${
          toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
        }`}>
          {toast.msg}
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3 flex items-center gap-3">
            <span className="text-sm text-gray-500">Total outstanding fine</span>
            <FineBadge amount={totalFine} />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 border-b border-gray-200">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.key
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
              {t.count !== null && (
                <span className="ml-1.5 bg-gray-100 text-gray-600 rounded-full px-2 py-0.5 text-xs">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── TAB: Browse & Borrow ── */}
        {tab === 'browse' && (
          <section>
            <input
              className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm mb-5 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
              placeholder="Search by title or author…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button></button>
            {books.length === 0 && (
              <p className="text-sm text-gray-400 py-8 text-center">No books found.</p>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {books.map((book) => {
                const available = book.available_quantity > 0;
                const isBusy = busyId === book.id;

                return (
                  <div key={book.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-col justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-900 leading-tight">{book.title}</h3>
                      <p className="text-sm text-gray-500 mt-0.5">{book.author}</p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        {book.category && (
                          <span className="inline-flex items-center rounded-full bg-brand-50 text-brand-700 px-2.5 py-0.5 text-xs font-medium">
                            {book.category}
                          </span>
                        )}
                        {book.published_year && (
                          <span className="inline-flex items-center rounded-full bg-gray-100 text-gray-600 px-2.5 py-0.5 text-xs font-medium">
                            {book.published_year}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100">
                      <span className={`text-xs font-medium ${available ? 'text-emerald-600' : 'text-red-500'}`}>
                        {book.available_quantity}/{book.total_quantity} available
                      </span>
                      <button
                        disabled={!available || isBusy}
                        onClick={() => handleBorrow(book.id)}
                        className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
                          available
                            ? 'bg-brand-600 text-white hover:bg-brand-700'
                            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        } disabled:opacity-50`}
                      >
                        {isBusy ? 'Borrowing…' : available ? 'Borrow' : 'Unavailable'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ── TAB: My Books (currently borrowed) ── */}
        {tab === 'mine' && (
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
            {borrowed.length === 0 && (
              <p className="text-sm text-gray-400 p-6 text-center">You have no books currently borrowed.</p>
            )}
            {borrowed.map((r) => {
              const overdue = Number(r.days_overdue) > 0;
              return (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="font-medium text-gray-900">{r.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      by {r.author} · Due {new Date(r.due_date).toLocaleDateString()}
                    </p>
                    {overdue && (
                      <p className="text-xs text-red-600 font-medium mt-1">
                        {r.days_overdue} day(s) overdue
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <FineBadge amount={r.live_fine} />
                    <button
                      disabled={busyId === r.id}
                      onClick={() => handleReturn(r.id)}
                      className="rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-50"
                    >
                      {busyId === r.id ? 'Returning…' : 'Return'}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* ── TAB: History (returned books) ── */}
        {tab === 'history' && (
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
            {returned.length === 0 && (
              <p className="text-sm text-gray-400 p-6 text-center">No return history yet.</p>
            )}
            {returned.map((r) => {
              const fine = Number(r.live_fine);
              return (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="font-medium text-gray-900">{r.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Borrowed {new Date(r.borrow_date).toLocaleDateString()} ·
                      Returned {new Date(r.return_date).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    {fine > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5 text-xs font-medium">
                        ₹{fine.toFixed(2)} fine
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-medium">
                        On time
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}