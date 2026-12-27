import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { deviceDb } from "./db";
import { readFile } from "./media-files";

// Showing pictures from the device (docs/architecture/media.md, MEDIA-10,
// MEDIA-12, MEDIA-16), never from an address.

/** A picture read from the device, ready to show: its size is known, so nothing moves around it. */
export interface LoadedPicture {
  url: string;
  width: number;
  height: number;
}

/** Null when the picture isn't on the device, or the browser can't show it. */
async function read(sha256: string): Promise<LoadedPicture | null> {
  const file = await readFile(sha256).catch(() => null);
  if (!file) return null;
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(image.src);
    return null;
  }
  return { url: image.src, width: image.naturalWidth, height: image.naturalHeight };
}

/** The pictures a screen shows. They stay in memory until it releases them. */
export interface Pictures {
  /** Reads a picture, once; null without one, while it isn't on the device, or once released. */
  load(sha256: string | null): Promise<LoadedPicture | null>;
  /** Frees them; what is asked for after that would never be freed, so it isn't read. */
  release(): void;
  /** Takes `release` back, when React shows the screen again. */
  reopen(): void;
}

export function openPictures(): Pictures {
  let open = new Map<string, Promise<LoadedPicture | null>>();
  let released = false;
  return {
    async load(sha256) {
      if (sha256 === null || released) return null;
      const reading = open.get(sha256) ?? read(sha256);
      open.set(sha256, reading);
      const picture = await reading;
      // It may arrive before it is asked for again.
      if (!picture) open.delete(sha256);
      return picture;
    },
    release() {
      released = true;
      for (const reading of open.values()) {
        void reading.then((picture) => {
          if (picture) URL.revokeObjectURL(picture.url);
        });
      }
      open = new Map();
    },
    reopen() {
      released = false;
    },
  };
}

/** The pictures of the screen that calls it, released when it goes. */
export function usePictures(): Pictures {
  const [pictures] = useState(openPictures);
  useEffect(() => {
    pictures.reopen();
    return () => pictures.release();
  }, [pictures]);
  return pictures;
}

/**
 * One picture, such as an opened search result's: undefined while it is read,
 * and null while it isn't on the device. It appears once it has arrived.
 */
export function usePicture(sha256: string | null): LoadedPicture | null | undefined {
  // With the hash it is about: until the next answer, a live query keeps the last one.
  const stored = useLiveQuery(async () => {
    const count = sha256 ? await deviceDb().media.where("sha256").equals(sha256).count() : 0;
    return { sha256, here: count > 0 };
  }, [sha256]);
  const here = stored?.sha256 === sha256 ? stored.here : undefined;
  const [read, setRead] = useState<{ sha256: string; picture: LoadedPicture | null } | null>(null);
  useEffect(() => {
    if (sha256 === null || !here) return;
    const pictures = openPictures();
    let current = true;
    void pictures.load(sha256).then((picture) => {
      if (current) setRead({ sha256, picture });
    });
    return () => {
      current = false;
      setRead(null);
      pictures.release();
    };
  }, [sha256, here]);
  if (sha256 === null || here === false) return null;
  return read?.sha256 === sha256 ? read.picture : undefined;
}
