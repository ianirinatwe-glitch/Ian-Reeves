import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  User as FirebaseUser,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocFromServer,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { RocketParameters, MonteCarloConfig } from "../simulation/types";
import { AerodynamicInputs } from "../simulation/aerodynamics";

// 1. Initialize Firebase services
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId); /* CRITICAL: Required for dynamic resolution */
export const auth = getAuth(app);

// 2. Types & Interface declarations
export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

// 3. Unified error handling wrapper required by Skill Guidelines
export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Policy Exception: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// 4. Test connection on startup (as required by Firestore validation blueprint)
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error: any) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.warn("Please check your offline state or target database configuration.");
    }
  }
}

// 5. Saved Project Interface
export interface AerospaceProject {
  id: string;
  userId: string;
  name: string;
  createdAt: number; // stores millisecond Epoch values
  updatedAt: number;
  params: RocketParameters;
  aeroInputs: AerodynamicInputs;
  activePreset?: string;
  thrustCurveName?: string;
  thrustCurve?: { time: number; thrust: number }[];
  useWaveDrag?: boolean;
  simResult?: any;
  mcConfig?: MonteCarloConfig;
  mcResult?: any;
  /** Component model from the Rocket Designer (absent in older projects). */
  design?: import("../vehicle/types").VehicleDesign;
}

// --- PROJECT LEVEL FIREBASE OPERATIONS ---

// Retrieve all projects owned by the currently authenticated user
export async function getUserProjects(userId: string): Promise<AerospaceProject[]> {
  const path = "projects";
  try {
    const q = query(collection(db, path), where("userId", "==", userId));
    const snapshot = await getDocs(q);
    const projects: AerospaceProject[] = [];
    snapshot.forEach((d) => {
      projects.push(d.data() as AerospaceProject);
    });
    // Sort descending by updated dates
    return projects.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.warn("Cloud project sync paused (offline or network):", err);
    return [];
  }
}

// Save or overwrite a single aerospace project
export async function saveProject(project: AerospaceProject): Promise<void> {
  const path = `projects/${project.id}`;
  try {
    const ref = doc(db, "projects", project.id);
    await setDoc(ref, {
      ...project,
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.warn("Firestore save failed (offline or policy):", err);
    throw err; // callers must not report success for a write that did not happen
  }
}

// Rename an existing project
export async function renameProject(projectId: string, newName: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const ref = doc(db, "projects", projectId);
    await updateDoc(ref, {
      name: newName,
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.warn("Firestore rename deferred:", err);
  }
}

// Delete an existing project
export async function deleteProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    const ref = doc(db, "projects", projectId);
    await deleteDoc(ref);
  } catch (err) {
    console.warn("Firestore delete deferred:", err);
  }
}

// Fetch a single project by ID (e.g. for loading shared links)
export async function getProjectById(projectId: string): Promise<AerospaceProject | null> {
  const path = `projects/${projectId}`;
  try {
    const ref = doc(db, "projects", projectId);
    const d = await getDoc(ref);
    if (d.exists()) {
      return d.data() as AerospaceProject;
    }
    return null;
  } catch (err) {
    console.warn("Get project by ID failed:", err);
    return null;
  }
}

// User Profile Registration
export async function registerUserProfile(user: FirebaseUser): Promise<void> {
  try {
    const ref = doc(db, "users", user.uid);
    await setDoc(ref, {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || user.email?.split("@")[0] || "Aerospace Engineer",
      photoURL: user.photoURL || "",
      updatedAt: Date.now(),
    }, { merge: true });
  } catch (err) {
    console.warn("User profile sync deferred (offline mode):", err);
  }
}

// Google Authentication
export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  if (res.user) {
    await registerUserProfile(res.user);
  }
  return res.user;
}
