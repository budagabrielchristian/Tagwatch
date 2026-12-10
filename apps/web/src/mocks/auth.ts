import { StoreCode, type User, type UserSettings } from "@tagwatch/shared";
import { DEMO_USER_ID, dropUserData, switchUser } from "./db";

/**
 * Conturile simulate, ținute în localStorage până pornește backend-ul.
 * Parolele se păstrează doar ca hash SHA-256 cu sare; serverul real va folosi argon2id.
 */
interface StoredUser extends Omit<User, "hasPassword"> {
  salt: string;
  hash: string;
  settings: UserSettings;
}

const USERS_KEY = "tagwatch:mock-users:v1";
const SESSION_KEY = "tagwatch:mock-session:v1";

export const defaultSettings = (): UserSettings => ({
  notifications: {
    telegram: true,
    email: true,
    weeklyDigest: false,
    quietHours: { enabled: true, from: "22:00", to: "08:00" },
  },
  preferences: { stores: [...StoreCode.options], defaultMinDropPct: null, sizes: { shoes: null, clothes: null, jeans: null } },
});

/** Contul demonstrativ: intră cu un clic din pagina de conectare, fără parolă cunoscută. */
const demoUser = (): StoredUser => ({
  id: DEMO_USER_ID,
  email: "demo@tagwatch.example",
  name: "Cont demo",
  createdAt: new Date(Date.now() - 86400e3 * 46).toISOString(),
  salt: "demo",
  hash: "",
  settings: defaultSettings(),
});

function loadUsers(): StoredUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as StoredUser[];
      // Magazinele s-au schimbat (eMAG a ieșit, au intrat cele pe care le putem citi): cine le avea pe toate
      // bifate le primește pe toate noile; mărimile din profil pornesc goale.
      for (const u of saved) {
        const prefs = u.settings.preferences;
        const had = prefs.stores as string[];
        const kept = StoreCode.options.filter((x) => had.includes(x));
        prefs.stores = had.includes("emag") && had.length >= 3 ? [...StoreCode.options] : kept.length ? kept : [...StoreCode.options];
        prefs.sizes ??= { shoes: null, clothes: null, jeans: null };
      }
      return saved;
    }
  } catch {
    /* pornim de la zero */
  }
  return [demoUser()];
}

let users = loadUsers();

function saveUsers() {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    /* fără stocare */
  }
}

async function hashPassword(password: string, salt: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const publicUser = ({ id, email, name, createdAt, hash }: StoredUser): User => ({
  id,
  email,
  name,
  createdAt,
  hasPassword: Boolean(hash),
});
const byEmail = (email: string) => users.find((u) => u.email.toLowerCase() === email.toLowerCase());

let sessionId: string | null = (() => {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
})();
if (sessionId && !users.some((u) => u.id === sessionId)) sessionId = null;
switchUser(sessionId);

function setSession(id: string | null) {
  sessionId = id;
  switchUser(id);
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* sesiunea ține până la reîncărcare */
  }
}

const current = () => users.find((u) => u.id === sessionId) ?? null;

export const auth = {
  me(): User | null {
    const u = current();
    return u ? publicUser(u) : null;
  },

  async register(name: string, email: string, password: string): Promise<User | { error: string; field: string }> {
    if (byEmail(email)) return { error: "Există deja un cont cu emailul ăsta. Conectează-te.", field: "email" };
    const salt = crypto.randomUUID();
    const user: StoredUser = {
      id: `u-${crypto.randomUUID().slice(0, 8)}`,
      email,
      name: name.trim(),
      createdAt: new Date().toISOString(),
      salt,
      hash: await hashPassword(password, salt),
      settings: defaultSettings(),
    };
    users.push(user);
    saveUsers();
    setSession(user.id);
    return publicUser(user);
  },

  async login(email: string, password: string): Promise<User | null> {
    const u = byEmail(email);
    // Același răspuns pentru email necunoscut și parolă greșită: nu dezvăluim cine are cont.
    if (!u || !u.hash || (await hashPassword(password, u.salt)) !== u.hash) return null;
    setSession(u.id);
    return publicUser(u);
  },

  loginDemo(): User {
    let u = users.find((x) => x.id === DEMO_USER_ID);
    if (!u) {
      u = demoUser();
      users.push(u);
      saveUsers();
    }
    setSession(u.id);
    return publicUser(u);
  },

  logout() {
    setSession(null);
  },

  update(patch: { name?: string; email?: string }): User | { error: string; field: string } | null {
    const u = current();
    if (!u) return null;
    if (patch.email && patch.email.toLowerCase() !== u.email.toLowerCase() && byEmail(patch.email)) {
      return { error: "Emailul ăsta e folosit de alt cont.", field: "email" };
    }
    if (patch.name) u.name = patch.name.trim();
    if (patch.email) u.email = patch.email;
    saveUsers();
    return publicUser(u);
  },

  async changePassword(currentPassword: string, next: string): Promise<"ok" | "wrong" | "none"> {
    const u = current();
    if (!u) return "none";
    // Contul demo n-are parolă: și-o poate seta direct.
    if (u.hash && (await hashPassword(currentPassword, u.salt)) !== u.hash) return "wrong";
    u.salt = crypto.randomUUID();
    u.hash = await hashPassword(next, u.salt);
    saveUsers();
    return "ok";
  },

  settings(): UserSettings | null {
    return current()?.settings ?? null;
  },

  saveSettings(s: UserSettings): UserSettings | null {
    const u = current();
    if (!u) return null;
    u.settings = s;
    saveUsers();
    return s;
  },

  deleteAccount() {
    const u = current();
    if (!u) return;
    users = users.filter((x) => x.id !== u.id);
    saveUsers();
    dropUserData(u.id);
    setSession(null);
  },
};
