
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Note, NoteCategory, User, Toast } from './types';
import { CATEGORIES, Icons } from './constants';
import { apiService } from './services/apiService';
import { auth } from './services/firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  onAuthStateChanged, 
  signOut,
  updateProfile
} from 'firebase/auth';

const App: React.FC = () => {
  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authError, setAuthError] = useState('');

  // App State
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<NoteCategory | 'All'>('All');
  
  // UI State
  const [isSyncing, setIsSyncing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const recognitionRef = useRef<any>(null);

  // --- Effects ---

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser({
          id: currentUser.uid,
          email: currentUser.email || '',
          name: currentUser.displayName || 'Người dùng'
        });
      } else {
        setUser(null);
        setNotes([]);
        setSelectedNoteId(null);
      }
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      setIsLoadingNotes(true);
      apiService.fetchNotes(user.id)
        .then(fetched => {
          setNotes(fetched || []);
          setIsLoadingNotes(false);
        })
        .catch(() => {
          addToast('Lỗi tải dữ liệu', 'error');
          setIsLoadingNotes(false);
        });
    }
  }, [user]);

  // --- Helpers ---

  const addToast = (message: string, type: Toast['type']) => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  };

  const handleAuthAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthLoading(true);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCredential.user, { displayName: fullName });
      }
    } catch (err: any) {
      let msg = "Lỗi hệ thống.";
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        msg = "Sai thông tin đăng nhập.";
      }
      setAuthError(msg);
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleLogout = () => {
    signOut(auth);
    setIsSidebarOpen(false);
  };

  const selectedNote = useMemo(() => notes.find(n => n.id === selectedNoteId), [notes, selectedNoteId]);

  const filteredNotes = useMemo(() => {
    return notes
      .filter(note => {
        const matchesSearch = note.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                             note.content.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesFilter = activeFilter === 'All' || note.category === activeFilter;
        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => {
        if (a.isFavorite && !b.isFavorite) return -1;
        if (!a.isFavorite && b.isFavorite) return 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, searchQuery, activeFilter]);

  const createNote = () => {
    if (!user) return;
    const newNote: Note = {
      id: Date.now().toString(),
      userId: user.id,
      title: '',
      content: '',
      category: activeFilter === 'All' ? 'Personal' : activeFilter,
      updatedAt: Date.now(),
      isFavorite: false,
      tags: [],
    };
    setNotes(prev => [newNote, ...prev]);
    setSelectedNoteId(newNote.id);
    apiService.syncNote(user.id, newNote);
    setIsSidebarOpen(false);
    addToast('Đã tạo ghi chú', 'success');
  };

  const updateNote = (id: string, updates: Partial<Note>) => {
    if (!user) return;
    setIsSyncing(true);
    setNotes(prev => {
      const updated = prev.map(n => n.id === id ? { ...n, ...updates, updatedAt: Date.now() } : n);
      const toSync = updated.find(n => n.id === id);
      if (toSync) {
        apiService.syncNote(user.id, toSync)
          .then(() => setIsSyncing(false))
          .catch(() => {
            setIsSyncing(false);
            addToast('Lỗi đồng bộ', 'error');
          });
      }
      return updated;
    });
  };

  const handleDeleteTrigger = () => {
    if (selectedNoteId) {
      setShowDeleteConfirm(true);
    }
  };

  const confirmDelete = async () => {
    if (!user || !selectedNoteId) return;
    try {
      await apiService.deleteNote(user.id, selectedNoteId);
      setNotes(prev => prev.filter(n => n.id !== selectedNoteId));
      setSelectedNoteId(null);
      setShowDeleteConfirm(false);
      addToast('Đã xóa ghi chú', 'info');
    } catch (e) {
      addToast('Lỗi khi xóa ghi chú', 'error');
      setShowDeleteConfirm(false);
    }
  };

  const toggleSpeech = () => {
    if (!('webkitSpeechRecognition' in window)) return addToast('Không hỗ trợ giọng nói', 'error');
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      const SpeechRecognition = (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.lang = 'vi-VN';
      recognitionRef.current.onresult = (e: any) => {
        const text = e.results[0][0].transcript;
        if (selectedNoteId) updateNote(selectedNoteId, { content: (selectedNote?.content || '') + ' ' + text });
      };
      recognitionRef.current.onend = () => setIsListening(false);
      recognitionRef.current.start();
      setIsListening(true);
      addToast('Đang nghe...', 'info');
    }
  };

  // --- Views ---

  if (isAuthLoading) return (
    <div className="h-screen w-full flex items-center justify-center bg-white">
      <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  if (!user) return (
    <div className="h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl p-8 animate-fade-in border border-slate-100">
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-xl mb-4">
            <Icons.Cloud />
          </div>
          <h1 className="text-3xl font-black text-slate-900">CloudNote</h1>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-1">Ghi chú đồng bộ</p>
        </div>

        <form onSubmit={handleAuthAction} className="space-y-4">
          {authMode === 'register' && (
            <input 
              type="text" required placeholder="Họ và tên" 
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-sm transition-all"
              value={fullName} onChange={e => setFullName(e.target.value)}
            />
          )}
          <input 
            type="email" required placeholder="Email" 
            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-sm transition-all"
            value={email} onChange={e => setEmail(e.target.value)}
          />
          <input 
            type="password" required placeholder="Mật khẩu" 
            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-sm transition-all"
            value={password} onChange={e => setPassword(e.target.value)}
          />
          {authError && <p className="text-red-500 text-xs font-bold px-2">{authError}</p>}
          <button className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg active:scale-95 transition-all">
            {authMode === 'login' ? 'Đăng nhập' : 'Đăng ký'}
          </button>
        </form>

        <button onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')} className="w-full mt-6 text-xs font-bold text-slate-400 hover:text-indigo-600 uppercase tracking-widest transition-colors">
          {authMode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full flex overflow-hidden bg-white select-none relative">
      {/* Sidebar Overlay */}
      <div className={`fixed inset-0 z-50 transition-opacity duration-300 ${isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setIsSidebarOpen(false)}></div>
        <aside className={`absolute top-0 left-0 h-full w-72 bg-white shadow-2xl transition-transform duration-300 transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} flex flex-col`}>
          <div className="p-8 border-b border-slate-50">
             <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-lg">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900 truncate leading-none">{user.name}</p>
                  <p className="text-[10px] text-slate-400 font-bold truncate mt-1 tracking-tight">{user.email}</p>
                </div>
             </div>
             <button onClick={createNote} className="w-full py-3.5 bg-indigo-600 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 active:scale-95 transition-all">
               <Icons.Plus /> Ghi chú mới
             </button>
          </div>
          
          <nav className="flex-1 p-4 space-y-1 overflow-y-auto no-scrollbar">
            <button onClick={() => { setActiveFilter('All'); setIsSidebarOpen(false); }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm ${activeFilter === 'All' ? 'bg-indigo-50 text-indigo-600' : 'text-slate-500 hover:bg-slate-50'}`}>
              <Icons.List /> Tất cả ghi chú
              <span className="ml-auto text-[10px] bg-slate-100 px-2 py-0.5 rounded-full">{notes.length}</span>
            </button>
            <div className="h-px bg-slate-50 my-4 mx-4"></div>
            {CATEGORIES.map(cat => {
              const count = notes.filter(n => n.category === cat.name).length;
              return (
                <button key={cat.name} onClick={() => { setActiveFilter(cat.name as NoteCategory); setIsSidebarOpen(false); }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm ${activeFilter === cat.name ? 'bg-slate-50 text-slate-900 border border-slate-100' : 'text-slate-400 hover:bg-slate-50 transition-colors'}`}>
                  <div className={`w-2 h-2 rounded-full ${cat.color.split(' ')[0]}`}></div> {cat.name}
                  <span className="ml-auto text-[10px] bg-slate-100 px-2 py-0.5 rounded-full opacity-60">{count}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-50">
            <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-4 text-slate-400 hover:text-red-500 font-bold text-xs uppercase tracking-widest rounded-2xl active:scale-95 transition-all">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              Đăng xuất
            </button>
          </div>
        </aside>
      </div>

      {/* Main UI */}
      <div className="flex flex-col h-full w-full">
        {/* Header */}
        <header className="px-6 h-20 flex items-center justify-between border-b border-slate-50 shrink-0 bg-white sticky top-0 z-10">
          <button onClick={() => setIsSidebarOpen(true)} className="p-2 -ml-2 text-slate-400 active:bg-slate-50 rounded-xl transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="flex items-center gap-2 overflow-hidden px-2">
            <span className="font-black text-slate-900 tracking-tighter text-lg whitespace-nowrap">
              {activeFilter === 'All' ? 'Tất cả' : activeFilter}
              <span className="ml-2 text-indigo-500 opacity-60">({filteredNotes.length})</span>
            </span>
          </div>
          <button onClick={createNote} className="w-10 h-10 flex items-center justify-center bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all active:scale-90 shadow-sm">
            <Icons.Plus />
          </button>
        </header>

        {/* Content Container */}
        <div className="flex-1 relative flex overflow-hidden">
          {/* Note List Section */}
          <section className={`absolute inset-0 z-0 bg-slate-50/30 flex flex-col md:static md:w-80 lg:w-96 md:border-r border-slate-100 transition-transform duration-300 ${selectedNoteId ? '-translate-x-full md:translate-x-0' : 'translate-x-0'}`}>
            <div className="p-5 bg-white/80 backdrop-blur-md shrink-0">
               <div className="relative group">
                  <div className="absolute inset-y-0 left-4 flex items-center text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                    <Icons.Search />
                  </div>
                  <input 
                    type="text" placeholder="Tìm kiếm nội dung..." 
                    className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border-none rounded-2xl outline-none focus:ring-4 focus:ring-indigo-50 focus:bg-white transition-all font-semibold text-xs"
                    value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  />
               </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar pb-32">
              {isLoadingNotes ? (
                [1,2,3,4].map(i => <div key={i} className="h-28 bg-slate-100 rounded-[2rem] animate-pulse"></div>)
              ) : filteredNotes.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-200 p-8 text-center">
                  <div className="w-16 h-16 mb-4 opacity-10"><Icons.Grid /></div>
                  <p className="font-black text-[10px] uppercase tracking-widest">Không có dữ liệu</p>
                </div>
              ) : (
                filteredNotes.map(note => (
                  <button 
                    key={note.id} onClick={() => setSelectedNoteId(note.id)}
                    className={`w-full text-left p-6 bg-white rounded-[2rem] border transition-all duration-300 active:scale-[0.98] ${selectedNoteId === note.id ? 'border-indigo-600 shadow-xl ring-1 ring-indigo-600' : 'border-slate-50 shadow-sm hover:border-slate-200'}`}
                  >
                    <div className="flex justify-between items-start mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`text-[8px] font-black uppercase tracking-[0.2em] px-2 py-0.5 rounded-md border ${CATEGORIES.find(c => c.name === note.category)?.color || 'bg-slate-50 text-slate-400'}`}>{note.category}</span>
                        {note.isFavorite && <span className="text-red-500 scale-125"><Icons.HeartFilled /></span>}
                      </div>
                      <span className="text-[10px] text-slate-300 font-black">{new Date(note.updatedAt).toLocaleDateString('vi-VN', { day: 'numeric', month: 'short' })}</span>
                    </div>
                    <h3 className={`font-black text-sm mb-1 truncate ${selectedNoteId === note.id ? 'text-indigo-900' : 'text-slate-800'}`}>{note.title || 'Chưa đặt tiêu đề'}</h3>
                    <p className={`text-xs line-clamp-2 leading-relaxed font-medium ${selectedNoteId === note.id ? 'text-indigo-400' : 'text-slate-400'}`}>{note.content || 'Nội dung đang trống...'}</p>
                  </button>
                ))
              )}
            </div>

            {/* Mobile FAB */}
            <button onClick={createNote} className="fixed bottom-8 right-8 w-16 h-16 bg-indigo-600 text-white rounded-[1.5rem] shadow-2xl shadow-indigo-300 flex items-center justify-center z-20 active:scale-90 transition-all md:hidden">
              <Icons.Plus />
            </button>
          </section>

          {/* Editor Section */}
          <section className={`absolute inset-0 z-10 bg-white flex flex-col transition-transform duration-300 md:static md:flex-1 ${selectedNoteId ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`}>
            {!selectedNote ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-200 p-12 text-center bg-slate-50/10">
                <div className="w-24 h-24 mb-6 opacity-5"><Icons.Cloud /></div>
                <h3 className="font-black text-slate-300 uppercase tracking-[0.3em] text-xs">CloudNote Pro</h3>
                <p className="text-[10px] mt-2 font-bold text-slate-400">Chọn một ghi chú để bắt đầu soạn thảo</p>
              </div>
            ) : (
              <>
                <header className="h-20 px-6 border-b border-slate-50 flex items-center justify-between shrink-0 bg-white/95 backdrop-blur-xl z-20 sticky top-0">
                  <button onClick={() => setSelectedNoteId(null)} className="p-2.5 -ml-2 text-slate-400 active:bg-slate-50 rounded-xl md:hidden transition-colors">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path d="M15 19l-7-7 7-7" /></svg>
                  </button>
                  <div className="flex-1 flex items-center gap-2 justify-center md:justify-start md:px-4 min-w-0">
                    {isSyncing ? <span className="text-[9px] font-black uppercase text-indigo-400 tracking-widest animate-pulse">Syncing...</span> : <span className="text-[9px] font-black uppercase text-emerald-500 tracking-widest">Saved</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => updateNote(selectedNote.id, { isFavorite: !selectedNote.isFavorite })} className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all ${selectedNote.isFavorite ? 'bg-red-50 text-red-500' : 'text-slate-400 hover:bg-slate-50'}`}>
                      {selectedNote.isFavorite ? <Icons.HeartFilled /> : <Icons.Heart />}
                    </button>
                    <button onClick={toggleSpeech} className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all ${isListening ? 'bg-indigo-600 text-white shadow-lg animate-pulse' : 'text-slate-400 hover:bg-slate-50'}`}>
                      <Icons.Mic />
                    </button>
                    <button onClick={handleDeleteTrigger} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
                      <Icons.Trash />
                    </button>
                  </div>
                </header>
                
                <div className="flex-1 overflow-y-auto px-6 py-10 md:px-16 md:py-16 no-scrollbar select-text bg-white">
                  <div className="max-w-4xl mx-auto space-y-8 pb-20">
                    <div className="space-y-2">
                       <select 
                          value={selectedNote.category} onChange={e => updateNote(selectedNote.id, { category: e.target.value as NoteCategory })}
                          className="text-[9px] font-black uppercase tracking-[0.2em] bg-slate-50 rounded-lg px-3 py-1.5 outline-none border border-slate-100 text-slate-500 appearance-none cursor-pointer hover:bg-slate-100"
                        >
                          {CATEGORIES.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                        </select>
                        <input 
                          type="text" placeholder="Tiêu đề..." 
                          className="w-full text-4xl md:text-6xl font-black text-slate-900 border-none outline-none placeholder:text-slate-100 bg-transparent px-0 tracking-tighter"
                          value={selectedNote.title} onChange={e => updateNote(selectedNote.id, { title: e.target.value })}
                        />
                    </div>
                    <textarea 
                      placeholder="Nội dung ghi chú..." 
                      className="w-full min-h-[50vh] text-lg md:text-2xl font-medium leading-relaxed text-slate-600 border-none outline-none resize-none placeholder:text-slate-100 bg-transparent px-0"
                      value={selectedNote.content} onChange={e => updateNote(selectedNote.id, { content: e.target.value })}
                      spellCheck={false}
                    />
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <div className={`fixed inset-0 z-[110] flex items-center justify-center transition-all duration-300 ${showDeleteConfirm ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setShowDeleteConfirm(false)}></div>
        <div className={`relative bg-white rounded-[2.5rem] p-8 md:p-10 w-[90%] max-w-sm shadow-2xl border border-slate-100 transition-transform duration-300 ${showDeleteConfirm ? 'scale-100' : 'scale-90'}`}>
          <div className="flex flex-col items-center text-center space-y-6">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center shadow-inner">
               <Icons.Trash />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-black text-slate-900 tracking-tight">Xác nhận xóa</h2>
              <p className="text-sm text-slate-400 font-medium">Bạn muốn xóa note này?</p>
            </div>
            <div className="flex w-full gap-3 pt-4">
              <button 
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-4 bg-slate-50 text-slate-500 font-bold rounded-2xl hover:bg-slate-100 transition-colors active:scale-95"
              >
                Hủy
              </button>
              <button 
                onClick={confirmDelete}
                className="flex-1 py-4 bg-red-500 text-white font-bold rounded-2xl shadow-lg shadow-red-100 hover:bg-red-600 transition-all active:scale-95"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Toasts */}
      <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-3 w-[85%] md:w-auto pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className={`px-6 py-4 rounded-3xl shadow-2xl backdrop-blur-2xl text-[10px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-4 animate-fade-in border pointer-events-auto ${t.type === 'success' ? 'bg-indigo-600/90 text-white border-indigo-500' : t.type === 'error' ? 'bg-red-600/90 text-white border-red-500' : 'bg-slate-900/90 text-white border-slate-800'}`}>
            {t.message}
          </div>
        ))}
      </div>

      <style>{`
        .animate-fade-in { animation: fadeIn 0.3s ease-out forwards; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
};

export default App;
