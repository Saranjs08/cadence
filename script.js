// script.js - Complete Firebase Integration

// ================== IMPORTS ==================
import { 
  db, auth, collection, addDoc, getDocs, doc, updateDoc, deleteDoc, getDoc,
  query, where, orderBy, serverTimestamp, writeBatch, setDoc,
  signInWithGoogle, signOutUser, onAuthStateChange,
  signUpWithEmail, signInWithEmail
} from './firebase.js';

// ================== DATA STATE ==================
let currentUser = null;
let isOnline = false;
let syncInProgress = false;

// Local data
let events = [];
let todos = [];
let habits = [];
let notes = [];
let notifications = [];

// Firestore collection references
const getEventsRef = () => collection(db, `users/${currentUser?.uid}/events`);
const getTodosRef = () => collection(db, `users/${currentUser?.uid}/todos`);
const getHabitsRef = () => collection(db, `users/${currentUser?.uid}/habits`);
const getNotesRef = () => collection(db, `users/${currentUser?.uid}/notes`);
const getNotificationsRef = () => collection(db, `users/${currentUser?.uid}/notifications`);

// ================== AUTHENTICATION UI ==================
function showAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (!modal) createAuthModal();
  document.getElementById('auth-modal')?.classList.add('open');
}

function createAuthModal() {
  const modalHTML = `
    <div class="modal-overlay" id="auth-modal">
      <div class="modal" style="max-width: 420px;">
        <div class="modal-header">
          <div class="modal-title">Sign in to Cadence</div>
          <div class="modal-close" onclick="closeModal('auth-modal')">✕</div>
        </div>
        <div id="auth-tabs" style="display:flex; gap:8px; margin-bottom:20px; border-bottom:1px solid var(--border);">
          <button class="auth-tab active" data-tab="login" style="background:none; border:none; padding:8px 16px; cursor:pointer; color:var(--text2); font-weight:500;">Sign In</button>
          <button class="auth-tab" data-tab="signup" style="background:none; border:none; padding:8px 16px; cursor:pointer; color:var(--text2); font-weight:500;">Create Account</button>
        </div>
        <div id="auth-login-form">
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="form-input" type="email" id="login-email" placeholder="your@email.com">
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-input" type="password" id="login-password" placeholder="••••••••">
          </div>
          <button class="btn btn-primary" style="width:100%;" onclick="handleEmailSignIn()">Sign In</button>
        </div>
        <div id="auth-signup-form" style="display:none;">
          <div class="form-group">
            <label class="form-label">Name</label>
            <input class="form-input" type="text" id="signup-name" placeholder="Your name">
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="form-input" type="email" id="signup-email" placeholder="your@email.com">
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-input" type="password" id="signup-password" placeholder="•••••••• (min 6 chars)">
          </div>
          <button class="btn btn-primary" style="width:100%;" onclick="handleEmailSignUp()">Create Account</button>
        </div>
        <div style="text-align:center; margin:16px 0; color:var(--text3);">or</div>
        <button class="btn btn-ghost" style="width:100%; display:flex; align-items:center; justify-content:center; gap:10px;" onclick="handleGoogleSignIn()">
          <span>🔵</span> Continue with Google
        </button>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHTML);
  
  // Tab switching
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const isLogin = tab.dataset.tab === 'login';
      document.getElementById('auth-login-form').style.display = isLogin ? 'block' : 'none';
      document.getElementById('auth-signup-form').style.display = isLogin ? 'none' : 'block';
    };
  });
}

// Auth handlers
window.handleEmailSignIn = async () => {
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  try {
    const userCred = await signInWithEmail(email, password);
    currentUser = userCred.user;
    closeModal('auth-modal');
    showNotifToast(`Welcome back, ${currentUser.displayName || currentUser.email}!`, '👋', 'green');
    await syncAllData();
    renderAllPages();
  } catch (error) {
    showNotifToast(error.message, '❌', 'red');
  }
};

window.handleEmailSignUp = async () => {
  const name = document.getElementById('signup-name').value;
  const email = document.getElementById('signup-email').value;
  const password = document.getElementById('signup-password').value;
  if (password.length < 6) {
    showNotifToast('Password must be at least 6 characters', '❌', 'red');
    return;
  }
  try {
    const userCred = await signUpWithEmail(email, password);
    currentUser = userCred.user;
    // Update profile with display name
    // Note: You'd need to update the user profile separately
    closeModal('auth-modal');
    showNotifToast(`Welcome to Cadence, ${name || 'User'}!`, '🎉', 'green');
    // Initialize with sample data
    await initializeUserData();
    await syncAllData();
    renderAllPages();
  } catch (error) {
    showNotifToast(error.message, '❌', 'red');
  }
};

window.handleGoogleSignIn = async () => {
  try {
    const result = await signInWithGoogle();
    currentUser = result.user;
    closeModal('auth-modal');
    showNotifToast(`Welcome, ${currentUser.displayName || 'User'}!`, '👋', 'green');
    await syncAllData();
    renderAllPages();
  } catch (error) {
    showNotifToast(error.message, '❌', 'red');
  }
};

window.handleSignOut = async () => {
  try {
    await signOutUser();
    currentUser = null;
    events = [];
    todos = [];
    habits = [];
    notes = [];
    notifications = [];
    renderAllPages();
    showNotifToast('Signed out successfully', '👋', 'green');
    showAuthModal();
  } catch (error) {
    showNotifToast(error.message, '❌', 'red');
  }
};

// Update user area with auth state
function updateUserUI() {
  const userArea = document.querySelector('.user-area');
  if (currentUser) {
    const name = currentUser.displayName || currentUser.email?.split('@')[0] || 'User';
    const initial = name.charAt(0).toUpperCase();
    userArea.innerHTML = `
      <div class="avatar">${initial}</div>
      <div class="user-info">
        <div class="user-name">${name}</div>
        <div class="user-plan">${isOnline ? '● Synced' : '○ Offline'}</div>
      </div>
      <span style="color:var(--text3);font-size:14px;cursor:pointer;" onclick="handleSignOut()">🚪</span>
    `;
  } else {
    userArea.innerHTML = `
      <div class="avatar" style="cursor:pointer;" onclick="showAuthModal()">👤</div>
      <div class="user-info">
        <div class="user-name" style="cursor:pointer;" onclick="showAuthModal()">Sign In</div>
        <div class="user-plan">Sync your data</div>
      </div>
    `;
  }
}

// ================== FIRESTORE SYNC ==================
// Initialize user data with sample content
async function initializeUserData() {
  if (!currentUser) return;
  
  const sampleEvents = [
    { title: 'Team Standup', date: new Date().toISOString().split('T')[0], start: '09:00', end: '09:30', cat: 'work', priority: 'medium', color: '#60a5fa', location: 'Zoom', desc: 'Daily sync', tags: ['meeting'], reminder: 15, recur: 'daily', status: 'upcoming', createdAt: serverTimestamp() },
    { title: 'AWS Study Session', date: new Date().toISOString().split('T')[0], start: '19:00', end: '20:30', cat: 'study', priority: 'high', color: '#7c6af5', location: 'Home', desc: 'Cloud computing', tags: ['aws'], reminder: 30, recur: 'daily', status: 'upcoming', createdAt: serverTimestamp() },
    { title: 'Gym Workout', date: new Date().toISOString().split('T')[0], start: '07:00', end: '08:00', cat: 'health', priority: 'medium', color: '#34d399', location: 'Gym', desc: 'Cardio', tags: ['fitness'], reminder: 15, recur: 'none', status: 'upcoming', createdAt: serverTimestamp() }
  ];
  
  const sampleTodos = [
    { text: 'Complete project documentation', deadline: new Date().toISOString().split('T')[0], priority: 'high', done: false, createdAt: serverTimestamp() },
    { text: 'Review pull requests', deadline: new Date().toISOString().split('T')[0], priority: 'medium', done: false, createdAt: serverTimestamp() },
    { text: 'Read Atomic Habits', deadline: new Date(Date.now() + 86400000).toISOString().split('T')[0], priority: 'low', done: false, createdAt: serverTimestamp() }
  ];
  
  const sampleHabits = [
    { name: 'Morning Exercise', icon: '🏋️', streak: 0, target: 'Daily', days: [0,0,0,0,0,0,0], createdAt: serverTimestamp() },
    { name: 'Read 30 mins', icon: '📚', streak: 0, target: 'Daily', days: [0,0,0,0,0,0,0], createdAt: serverTimestamp() }
  ];
  
  const sampleNotes = [
    { title: 'Welcome to Cadence!', content: 'Your notes are now synced to the cloud. Add events, track habits, and stay productive!', date: new Date().toISOString().split('T')[0], createdAt: serverTimestamp() }
  ];
  
  // Batch write
  const batch = writeBatch(db);
  
  for (const ev of sampleEvents) {
    const ref = doc(collection(db, `users/${currentUser.uid}/events`));
    batch.set(ref, ev);
  }
  for (const todo of sampleTodos) {
    const ref = doc(collection(db, `users/${currentUser.uid}/todos`));
    batch.set(ref, todo);
  }
  for (const habit of sampleHabits) {
    const ref = doc(collection(db, `users/${currentUser.uid}/habits`));
    batch.set(ref, habit);
  }
  for (const note of sampleNotes) {
    const ref = doc(collection(db, `users/${currentUser.uid}/notes`));
    batch.set(ref, note);
  }
  
  await batch.commit();
}

// Sync all data from Firestore
async function syncAllData() {
  if (!currentUser) return;
  isOnline = true;
  syncInProgress = true;
  
  try {
    await Promise.all([
      syncEvents(),
      syncTodos(),
      syncHabits(),
      syncNotes(),
      syncNotifications()
    ]);
    showNotifToast('Data synced to cloud', '☁️', 'green');
  } catch (error) {
    console.error('Sync error:', error);
    isOnline = false;
    showNotifToast('Sync failed - working offline', '⚠️', 'red');
  }
  
  syncInProgress = false;
  updateUserUI();
}

async function syncEvents() {
  const q = query(getEventsRef(), orderBy('date', 'desc'));
  const snapshot = await getDocs(q);
  events = snapshot.docs.map(doc => ({ id: parseInt(doc.id) || doc.id, ...doc.data() }));
  // Convert string IDs to numbers for consistency with existing code
  events = events.map(e => ({ ...e, id: typeof e.id === 'string' ? parseInt(e.id.split('_')[1]) || Date.now() : e.id }));
}

async function syncTodos() {
  const snapshot = await getDocs(getTodosRef());
  todos = snapshot.docs.map(doc => ({ id: parseInt(doc.id) || doc.id, ...doc.data() }));
  todos = todos.map(t => ({ ...t, id: typeof t.id === 'string' ? parseInt(t.id.split('_')[1]) || Date.now() : t.id }));
}

async function syncHabits() {
  const snapshot = await getDocs(getHabitsRef());
  habits = snapshot.docs.map(doc => ({ id: parseInt(doc.id) || doc.id, ...doc.data() }));
}

async function syncNotes() {
  const snapshot = await getDocs(getNotesRef());
  notes = snapshot.docs.map(doc => ({ id: parseInt(doc.id) || doc.id, ...doc.data() }));
}

async function syncNotifications() {
  const snapshot = await getDocs(getNotificationsRef());
  notifications = snapshot.docs.map(doc => ({ id: parseInt(doc.id) || doc.id, ...doc.data() }));
}

// Save operations with Firestore
async function saveEventToFirestore(eventData) {
  if (!currentUser) return eventData.id;
  try {
    if (eventData.id) {
      const ref = doc(db, `users/${currentUser.uid}/events`, String(eventData.id));
      await updateDoc(ref, { ...eventData, updatedAt: serverTimestamp() });
    } else {
      const newId = Date.now();
      const ref = doc(db, `users/${currentUser.uid}/events`, String(newId));
      await setDoc(ref, { ...eventData, id: newId, createdAt: serverTimestamp() });
      eventData.id = newId;
    }
    return eventData.id;
  } catch (error) {
    console.error('Save event error:', error);
    return eventData.id;
  }
}

async function deleteEventFromFirestore(eventId) {
  if (!currentUser) return;
  try {
    const ref = doc(db, `users/${currentUser.uid}/events`, String(eventId));
    await deleteDoc(ref);
  } catch (error) {
    console.error('Delete event error:', error);
  }
}

async function saveTodoToFirestore(todoData) {
  if (!currentUser) return todoData.id;
  try {
    if (todoData.id) {
      const ref = doc(db, `users/${currentUser.uid}/todos`, String(todoData.id));
      await updateDoc(ref, { ...todoData, updatedAt: serverTimestamp() });
    } else {
      const newId = Date.now();
      const ref = doc(db, `users/${currentUser.uid}/todos`, String(newId));
      await setDoc(ref, { ...todoData, id: newId, createdAt: serverTimestamp() });
      todoData.id = newId;
    }
    return todoData.id;
  } catch (error) {
    console.error('Save todo error:', error);
    return todoData.id;
  }
}

async function deleteTodoFromFirestore(todoId) {
  if (!currentUser) return;
  try {
    const ref = doc(db, `users/${currentUser.uid}/todos`, String(todoId));
    await deleteDoc(ref);
  } catch (error) {
    console.error('Delete todo error:', error);
  }
}

async function saveHabitToFirestore(habitData) {
  if (!currentUser) return habitData.id;
  try {
    if (habitData.id) {
      const ref = doc(db, `users/${currentUser.uid}/habits`, String(habitData.id));
      await updateDoc(ref, { ...habitData, updatedAt: serverTimestamp() });
    } else {
      const newId = Date.now();
      const ref = doc(db, `users/${currentUser.uid}/habits`, String(newId));
      await setDoc(ref, { ...habitData, id: newId, createdAt: serverTimestamp() });
      habitData.id = newId;
    }
    return habitData.id;
  } catch (error) {
    console.error('Save habit error:', error);
    return habitData.id;
  }
}

async function saveNoteToFirestore(noteData) {
  if (!currentUser) return noteData.id;
  try {
    if (noteData.id) {
      const ref = doc(db, `users/${currentUser.uid}/notes`, String(noteData.id));
      await updateDoc(ref, { ...noteData, updatedAt: serverTimestamp() });
    } else {
      const newId = Date.now();
      const ref = doc(db, `users/${currentUser.uid}/notes`, String(newId));
      await setDoc(ref, { ...noteData, id: newId, createdAt: serverTimestamp() });
      noteData.id = newId;
    }
    return noteData.id;
  } catch (error) {
    console.error('Save note error:', error);
    return noteData.id;
  }
}

// ================== OVERRIDE CRUD OPERATIONS ==================
// Override the original functions to sync with Firebase

const originalSaveEvent = window.saveEvent;
window.saveEvent = async function() {
  const title = document.getElementById('ev-title').value.trim();
  if (!title) { showNotifToast('Please enter an event title', '⚠️', 'red'); return; }
  
  const evData = {
    title,
    desc: document.getElementById('ev-desc').value,
    date: document.getElementById('ev-date').value,
    start: document.getElementById('ev-start').value,
    end: document.getElementById('ev-end').value,
    cat: document.getElementById('ev-cat').value,
    priority: document.getElementById('ev-priority').value,
    location: document.getElementById('ev-location').value,
    reminder: parseInt(document.getElementById('ev-reminder').value),
    recur: document.getElementById('ev-recur').value,
    color: window.selectedColor,
    tags: [...window.currentTags],
    status: 'upcoming'
  };
  
  if (window.editingEventId) {
    const idx = events.findIndex(e => e.id === window.editingEventId);
    evData.id = window.editingEventId;
    events[idx] = { ...events[idx], ...evData };
    await saveEventToFirestore(evData);
    showNotifToast('Event updated!', '✅', 'green');
  } else {
    evData.id = Date.now();
    events.push(evData);
    await saveEventToFirestore(evData);
    showNotifToast('Event created!', '✅', 'green');
  }
  closeModal('event-modal');
  renderDashboard();
  if (document.getElementById('page-events').classList.contains('active')) renderAllEvents();
};

window.deleteEvent = async function(id) {
  events = events.filter(e => e.id !== id);
  await deleteEventFromFirestore(id);
  renderDashboard();
  if (document.getElementById('page-events').classList.contains('active')) renderAllEvents();
  showNotifToast('Event deleted', '🗑', 'red');
};

window.completeEvent = async function(id) {
  const ev = events.find(e => e.id === id);
  if (ev) {
    ev.status = 'completed';
    await saveEventToFirestore(ev);
    renderDashboard();
    if (document.getElementById('page-events').classList.contains('active')) renderAllEvents();
    showNotifToast(ev.title + ' marked complete!', '✅', 'green');
  }
};

// Todo overrides
window.toggleTodo = async function(id) {
  const t = todos.find(t => t.id === id);
  if (t) {
    t.done = !t.done;
    await saveTodoToFirestore(t);
    renderTodos();
  }
};

window.removeTodo = async function(id) {
  todos = todos.filter(t => t.id !== id);
  await deleteTodoFromFirestore(id);
  renderTodos();
};

window.addTodoModal = function() {
  document.getElementById('small-modal-title').textContent = 'Add Task';
  document.getElementById('small-modal-body').innerHTML = `
    <div class="form-group"><label class="form-label">Task</label><input class="form-input" id="new-todo-text" placeholder="Enter task description…"></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Deadline</label><input class="form-input" type="date" id="new-todo-date" value="${new Date().toISOString().split('T')[0]}"></div>
      <div class="form-group"><label class="form-label">Priority</label><select class="form-select" id="new-todo-pri"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></div>
    </div>`;
  document.getElementById('small-modal-save').onclick = async () => {
    const txt = document.getElementById('new-todo-text').value.trim();
    if (!txt) return;
    const newTodo = { 
      id: Date.now(), 
      text: txt, 
      deadline: document.getElementById('new-todo-date').value, 
      priority: document.getElementById('new-todo-pri').value, 
      done: false 
    };
    todos.push(newTodo);
    await saveTodoToFirestore(newTodo);
    closeModal('small-modal');
    renderTodos();
    showNotifToast('Task added!', '✅', 'green');
  };
  openModal('small-modal');
};

// Habit overrides
window.toggleHabit = async function(id, dayIdx) {
  const h = habits.find(h => h.id === id);
  if (h) {
    h.days[dayIdx] = h.days[dayIdx] ? 0 : 1;
    h.streak = h.days.filter(Boolean).length;
    await saveHabitToFirestore(h);
    renderHabits();
  }
};

window.addHabitModal = function() {
  document.getElementById('small-modal-title').textContent = 'Add Habit';
  document.getElementById('small-modal-body').innerHTML = `
    <div class="form-group"><label class="form-label">Habit Name</label><input class="form-input" id="new-habit-name" placeholder="e.g. Morning Run"></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Icon (emoji)</label><input class="form-input" id="new-habit-icon" value="🎯" maxlength="2"></div>
      <div class="form-group"><label class="form-label">Frequency</label><select class="form-select" id="new-habit-freq"><option>Daily</option><option>Weekdays</option><option>Weekends</option></select></div>
    </div>`;
  document.getElementById('small-modal-save').onclick = async () => {
    const name = document.getElementById('new-habit-name').value.trim();
    if (!name) return;
    const newHabit = { 
      id: Date.now(), 
      name, 
      icon: document.getElementById('new-habit-icon').value || '🎯', 
      streak: 0, 
      target: document.getElementById('new-habit-freq').value, 
      days: [0,0,0,0,0,0,0] 
    };
    habits.push(newHabit);
    await saveHabitToFirestore(newHabit);
    closeModal('small-modal');
    renderHabits();
    showNotifToast('Habit added!', '🔥', 'green');
  };
  openModal('small-modal');
};

// Note overrides
window.addNoteModal = function() {
  document.getElementById('small-modal-title').textContent = 'New Note';
  document.getElementById('small-modal-body').innerHTML = `
    <div class="form-group"><label class="form-label">Title</label><input class="form-input" id="new-note-title" placeholder="Note title…"></div>
    <div class="form-group"><label class="form-label">Content</label><textarea class="form-textarea" id="new-note-content" style="min-height:120px" placeholder="Write your note…"></textarea></div>`;
  document.getElementById('small-modal-save').onclick = async () => {
    const title = document.getElementById('new-note-title').value.trim() || 'Untitled';
    const content = document.getElementById('new-note-content').value;
    const newNote = { id: Date.now(), title, content, date: new Date().toISOString().split('T')[0] };
    notes.unshift(newNote);
    await saveNoteToFirestore(newNote);
    closeModal('small-modal');
    renderNotes();
    showNotifToast('Note saved!', '📝', 'green');
  };
  openModal('small-modal');
};

window.openNoteEdit = async function(id) {
  const n = notes.find(n => n.id === id);
  if (!n) return;
  document.getElementById('small-modal-title').textContent = 'Edit Note';
  document.getElementById('small-modal-body').innerHTML = `
    <div class="form-group"><label class="form-label">Title</label><input class="form-input" id="new-note-title" value="${n.title.replace(/"/g, '&quot;')}"></div>
    <div class="form-group"><label class="form-label">Content</label><textarea class="form-textarea" id="new-note-content" style="min-height:120px">${n.content.replace(/</g, '&lt;')}</textarea></div>`;
  document.getElementById('small-modal-save').onclick = async () => {
    n.title = document.getElementById('new-note-title').value.trim() || 'Untitled';
    n.content = document.getElementById('new-note-content').value;
    n.date = new Date().toISOString().split('T')[0];
    await saveNoteToFirestore(n);
    closeModal('small-modal');
    renderNotes();
    showNotifToast('Note updated!', '📝', 'green');
  };
  openModal('small-modal');
};

// ================== RENDER ALL PAGES ==================
function renderAllPages() {
  renderDashboard();
  if (document.getElementById('page-calendar').classList.contains('active')) renderCalendar();
  if (document.getElementById('page-events').classList.contains('active')) renderAllEvents();
  if (document.getElementById('page-todo').classList.contains('active')) renderTodos();
  if (document.getElementById('page-habits').classList.contains('active')) renderHabits();
  if (document.getElementById('page-notes').classList.contains('active')) renderNotes();
  if (document.getElementById('page-notifications').classList.contains('active')) renderNotifCenter();
  if (document.getElementById('page-admin').classList.contains('active')) renderAdmin();
}

// ================== INITIALIZATION ==================
// Set up auth state listener
onAuthStateChange(async (user) => {
  currentUser = user;
  updateUserUI();
  
  if (user) {
    await syncAllData();
    renderAllPages();
  } else {
    // Show auth modal after a short delay
    setTimeout(() => {
      if (!currentUser) showAuthModal();
    }, 500);
  }
});

// Export functions for global access
window.showAuthModal = showAuthModal;
window.handleSignOut = handleSignOut;
window.syncAllData = syncAllData;