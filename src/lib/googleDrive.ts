import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "./firebase";

// In-memory cache for the Google Drive access token
let driveAccessToken: string | null = null;

// Determine if Google Drive is authorized
export function isDriveAuthorized(): boolean {
  return driveAccessToken !== null;
}

// Clear cached token (e.g. on logout)
export function clearDriveToken() {
  driveAccessToken = null;
}

// Request Google Drive access (grants drive.file scope)
export async function authorizeDrive(): Promise<string> {
  const provider = new GoogleAuthProvider();
  // Request Google Drive specific scope
  provider.addScope("https://www.googleapis.com/auth/drive.file");
  
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Failed to capture access token from Google identity provider system.");
    }
    driveAccessToken = credential.accessToken;
    return driveAccessToken;
  } catch (error: any) {
    console.error("Google Drive connection handshakes failed:", error);
    throw error;
  }
}

// Retrieve cached access token, authorize if missing
export async function getDriveToken(): Promise<string | null> {
  if (driveAccessToken) {
    return driveAccessToken;
  }
  return null;
}

// Set token manually (e.g. if we captured it during a previous login flow in the same session)
export function setDriveToken(token: string) {
  driveAccessToken = token;
}

// Define interface for Google Drive listed files
export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime?: string;
}

/**
 * List files created by this application in Google Drive
 */
export async function listDriveFiles(): Promise<DriveFile[]> {
  const token = await getDriveToken();
  if (!token) throw new Error("Google Drive access token is not authorized. Please handshake credentials.");

  // Request files filter by and name starting with 'omega_' and not trashed
  const queryParam = encodeURIComponent("name contains 'omega_' and trashed = false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${queryParam}&fields=files(id,name,mimeType,createdTime)&orderBy=modifiedTime%20desc`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errorDetails = await response.text();
    throw new Error(`Google Drive list failed: ${response.statusText}. Detail: ${errorDetails}`);
  }

  const data = await response.json();
  return data.files || [];
}

/**
 * Upload/Expose a project design to google drive
 * This supports creating and/or updating. If fileId is provided, we overwrite.
 */
export async function uploadToDrive(
  name: string,
  content: string,
  mimeType: string = "application/json",
  existingFileId?: string
): Promise<DriveFile> {
  const token = await getDriveToken();
  if (!token) throw new Error("Google Drive access token is not authorized. Please handshake credentials.");

  if (existingFileId) {
    // 1. Overwrite existing file content
    const mediaUrl = `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media`;
    const mediaResponse = await fetch(mediaUrl, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": mimeType,
      },
      body: content,
    });

    if (!mediaResponse.ok) {
      throw new Error(`Failed to upload media content to Google Drive: ${mediaResponse.statusText}`);
    }

    // 2. Overwrite file metadata (name) just to ensure name alignment is perfect
    const metaUrl = `https://www.googleapis.com/drive/v3/files/${existingFileId}`;
    const metaResponse = await fetch(metaUrl, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
    });

    if (!metaResponse.ok) {
      throw new Error(`Failed to sync metadata to Google Drive: ${metaResponse.statusText}`);
    }

    return await metaResponse.json();
  } else {
    // 1. Create file metadata first
    const metaUrl = "https://www.googleapis.com/drive/v3/files";
    const metaResponse = await fetch(metaUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        mimeType,
      }),
    });

    if (!metaResponse.ok) {
      const errorText = await metaResponse.text();
      throw new Error(`Failed to create Google Drive file metadata: ${metaResponse.statusText}. Detail: ${errorText}`);
    }

    const fileMeta = await metaResponse.json();
    const fileId = fileMeta.id;

    // 2. Upload file content to the created ID
    const mediaUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
    const mediaResponse = await fetch(mediaUrl, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": mimeType,
      },
      body: content,
    });

    if (!mediaResponse.ok) {
      throw new Error(`Failed to upload newly created file media content to Google Drive: ${mediaResponse.statusText}`);
    }

    return fileMeta;
  }
}

/**
 * Fetch design raw text/json from a Google Drive fileID
 */
export async function downloadFromDrive(fileId: string): Promise<string> {
  const token = await getDriveToken();
  if (!token) throw new Error("Google Drive access token is not authorized. Please handshake credentials.");

  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to download design file from Google Drive: ${response.statusText}`);
  }

  return await response.text();
}

/**
 * Delete a file created by the app in Google Drive
 */
export async function deleteFromDrive(fileId: string): Promise<void> {
  const token = await getDriveToken();
  if (!token) throw new Error("Google Drive access token is not authorized. Please handshake credentials.");

  const url = `https://www.googleapis.com/drive/v3/files/${fileId}`;
  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to delete file from Google Drive: ${response.statusText}`);
  }
}
