import { APP_CONFIG, getTodayKey } from './config.js';

const STORE_PROGRESS = 'progress';
const STORE_META = 'meta';
const STORE_DAILY = 'daily_logs';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(APP_CONFIG.DB_NAME, APP_CONFIG.DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
        db.createObjectStore(STORE_PROGRESS, { keyPath: 'kanji' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DAILY)) {
        db.createObjectStore(STORE_DAILY, { keyPath: 'date' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function runTx(db, storeName, mode, handler) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = handler(store);
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
  });
}

export class LocalStore {
  constructor() {
    this.db = null;
  }

  async init() {
    this.db = await openDB();
    const meta = await this.getMeta('app_state');
    if (!meta) {
      await this.setMeta('app_state', {
        currentRound: 1,
        completedRounds: 0,
        cycleStartDate: getTodayKey()
      });
    }
  }

  async getMeta(key) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => reject(req.error);
    });
  }

  async setMeta(key, value) {
    return runTx(this.db, STORE_META, 'readwrite', (store) => {
      store.put({ key, value });
    });
  }

  async getAllProgress() {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_PROGRESS, 'readonly');
      const req = tx.objectStore(STORE_PROGRESS).getAll();
      req.onsuccess = () => {
        const map = {};
        for (const item of req.result || []) {
          map[item.kanji] = item;
        }
        resolve(map);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async putProgress(record) {
    return runTx(this.db, STORE_PROGRESS, 'readwrite', (store) => {
      store.put(record);
    });
  }

  async putProgressBatch(records) {
    return runTx(this.db, STORE_PROGRESS, 'readwrite', (store) => {
      for (const rec of records) {
        store.put(rec);
      }
    });
  }

  async getDailyLog(date = getTodayKey()) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_DAILY, 'readonly');
      const req = tx.objectStore(STORE_DAILY).get(date);
      req.onsuccess = () => resolve(req.result || { date, studied: [], completed: [], answers: 0 });
      req.onerror = () => reject(req.error);
    });
  }

  async saveDailyLog(log) {
    return runTx(this.db, STORE_DAILY, 'readwrite', (store) => {
      store.put(log);
    });
  }

  async clearAll() {
    await runTx(this.db, STORE_PROGRESS, 'readwrite', (s) => s.clear());
    await runTx(this.db, STORE_DAILY, 'readwrite', (s) => s.clear());
    await this.setMeta('app_state', {
      currentRound: 1,
      completedRounds: 0,
      cycleStartDate: getTodayKey()
    });
  }

  getSettings() {
    try {
      const raw = localStorage.getItem(APP_CONFIG.SETTINGS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : { soundEnabled: true };
    } catch {
      return { soundEnabled: true };
    }
  }

  saveSettings(settings) {
    localStorage.setItem(APP_CONFIG.SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }

  saveAgentSummary(summary) {
    localStorage.setItem(APP_CONFIG.SUMMARY_STORAGE_KEY, JSON.stringify(summary, null, 2));
    window.__KANJI_APP_STATUS__ = summary;
  }
}
