import { useEffect, useState, useCallback } from 'react';
import Navbar from '../components/Navbar';
import FineBadge from '../components/FineBadge';
import api from '../api/axios';

const EMPTY_FORM = { title: '', author: '', published_year: '', category: '', total_quantity: 1 };

export default function LibrarianDashboard() {
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [books, setBooks] = useState([]);
  const [filter, setFilter] = useState('all');
  const [bookForm, setBookForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  const loadStats = useCallback(async () => {
    const { data } = await api.get('/admin/analytics');
    setStats(data);
  }, []);

  const loadRecords = useCallback(async (f = 'all') => {
    const params = {};
    if (f === 'overdue') params.overdueOnly = 'true';
    else if (f !== 'all') params.status = f;
    const { data } = await api.get('/admin/records', { params });
    setRecords(data.records);
  }, []);

  const loadStudents = useCallback(async () => {
    const { data } = await api.get('/admin/students');
    setStudents(data.students);
  }, []);

  const loadBooks = useCallback(async () => {
    const { data } = await api.get('/books');
    setBooks(data.books);
  }, []);

  useEffect(() => {
    loadStats();
    loadRecords();
    loadStudents();
    loadBooks();
  }, []);

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  async function handleFilterChange(f) {
    setFilter(f);
    await loadRecords(f);
  }

  async function handleMarkPaid(id) {
    setBusyId(id);
    try {
      await api.patch(`/admin/records/${id}/mark-paid`);
      showToast('Fine cleared');
      await Promise.all([loadRecords(filter), loadStats(), loadStudents()]);
    } finally {
      setBusyId(null);
    }
  }

  async function handleForceReturn(id) {
    setBusyId(id);
    try {
      await api.post(`/borrow/${id}/return`);
      showToast('Book marked as returned');
      await Promise.all([loadRecords(filter), loadStats(), loadStudents(), loadBooks()]);
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddBook(e) {
    e.preventDefault();
    setFormError('');
    try {
      await api.post('/books', {
        ...bookForm,
        total_quantity: Number(bookForm.total_quantity),
        published_year: bookForm.published_year ? Number(bookForm.published_year) : null,
      });
      setBookForm(EMPTY_FORM);
      showToast('Book added to catalog');
      await Promise.all([loadBooks(), loadStats()]);
    } catch (err) {
      setFormError(err.response?.data?.error || 'Could not add book');
    }
  }

  async function handleDeleteBook(id) {
    if (!window.confirm('Delete this book from the catalog?')) return;
    setBusyId(id);
    try {
      await api.delete(`/books/${id}`);
      showToast('Book deleted');
      await Promise.all([loadBooks(), loadStats()]);
    } catch (err) {
      showToast(err.response?.data?.error || 'Cannot delete', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'records', label: 'Borrow Records' },
    { key: 'students', label: 'Students & Fines' },
    { key: 'catalog', label: 'Catalog' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-lg text-sm font-medium shadow-lg ${
          toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
        }`}>
          {toast.msg}
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 py-6">
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Librarian Dashboard</h1>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 border-b border-gray-200 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
                tab === t.key
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── OVERVIEW ── */}
        {tab === 'overview' && stats && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Titles" value={stats.books.total_titles} detail={`${stats.books.available_copies} / ${stats.books.total_copies} copies free`} />
            <StatCard label="Active Loans" value={stats.loans.active} detail={`${stats.loans.total} total all-time`} />
            <StatCard label="Overdue" value={stats.overdueCount} detail="need follow-up" color="text-red-600" />
            <StatCard label="Total Fines" value={`₹${stats.fines.total.toFixed(2)}`} detail={`₹${stats.fines.fromReturned.toFixed(2)} from returns`} color="text-amber-600" />
          </div>
        )}

        {/* ── BORROW RECORDS ── */}
        {tab === 'records' && (
          <section>
            <div className="flex flex-wrap gap-2 mb-4">
              {['all', 'borrowed', 'overdue', 'returned'].map((f) => (
                <button
                  key={f}
                  onClick={() => handleFilterChange(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    filter === f
                      ? 'bg-brand-100 text-brand-700'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Book</th>
                    <th className="px-4 py-3 font-medium">Due</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Fine</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-800">{r.student_name}</p>
                        <p className="text-xs text-gray-400">{r.student_email}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-700">{r.title}</td>
                      <td className="px-4 py-3">
                        <span className="text-gray-700">{new Date(r.due_date).toLocaleDateString()}</span>
                        {Number(r.days_overdue) > 0 && (
                          <span className="block text-xs text-red-600">{r.days_overdue}d late</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          r.status === 'returned' ? 'bg-emerald-50 text-emerald-700' :
                          r.status === 'overdue' ? 'bg-red-50 text-red-700' :
                          'bg-blue-50 text-blue-700'
                        }`}>{r.status}</span>
                      </td>
                      <td className="px-4 py-3">
                        <FineBadge amount={r.live_fine} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        {r.status !== 'returned' && (
                          <button
                            disabled={busyId === r.id}
                            onClick={() => handleForceReturn(r.id)}
                            className="rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            Return
                          </button>
                        )}
                        {Number(r.live_fine) > 0 && r.status === 'returned' && (
                          <button
                            disabled={busyId === r.id}
                            onClick={() => handleMarkPaid(r.id)}
                            className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            Clear fine
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {records.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-400">No records match this filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── STUDENTS & FINES ── */}
        {tab === 'students' && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Active Loans</th>
                  <th className="px-4 py-3 font-medium">Total Loans</th>
                  <th className="px-4 py-3 font-medium">Outstanding Fine</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {Number(s.active_loans) > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-xs font-medium">
                          {s.active_loans}
                        </span>
                      ) : (
                        <span className="text-gray-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{s.total_loans}</td>
                    <td className="px-4 py-3"><FineBadge amount={s.total_fine} /></td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{new Date(s.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {students.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-400">No students registered yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ── CATALOG ── */}
        {tab === 'catalog' && (
          <div className="grid lg:grid-cols-3 gap-6">
            {/* Add book form */}
            <form onSubmit={handleAddBook} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-3 h-fit">
              <h3 className="font-semibold text-gray-900">Add a book</h3>

              {formError && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{formError}</div>
              )}

              <input
                required
                placeholder="Title"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                value={bookForm.title}
                onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
              />
              <input
                required
                placeholder="Author"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                value={bookForm.author}
                onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Year"
                  type="number"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                  value={bookForm.published_year}
                  onChange={(e) => setBookForm({ ...bookForm, published_year: e.target.value })}
                />
                <input
                  placeholder="Category"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                  value={bookForm.category}
                  onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })}
                />
              </div>
              <input
                required
                type="number"
                min="1"
                placeholder="Total copies"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                value={bookForm.total_quantity}
                onChange={(e) => setBookForm({ ...bookForm, total_quantity: e.target.value })}
              />
              <button
                type="submit"
                className="w-full bg-brand-600 hover:bg-brand-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              >
                Add book
              </button>
            </form>

            {/* Book list */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
              {books.length === 0 && (
                <p className="text-sm text-gray-400 p-6 text-center">No books in catalog yet.</p>
              )}
              {books.map((b) => (
                <div key={b.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-gray-900">{b.title}</p>
                    <p className="text-xs text-gray-500">
                      {b.author}
                      {b.published_year && ` · ${b.published_year}`}
                      {b.category && ` · ${b.category}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-gray-400">
                      {b.available_quantity}/{b.total_quantity}
                    </span>
                    <button
                      disabled={busyId === b.id}
                      onClick={() => handleDeleteBook(b.id)}
                      className="rounded-lg bg-red-50 hover:bg-red-100 text-red-600 px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function StatCard({ label, value, detail, color = 'text-gray-900' }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`text-2xl font-semibold mt-1.5 ${color}`}>{value}</p>
      <p className="text-xs text-gray-400 mt-1">{detail}</p>
    </div>
  );
}