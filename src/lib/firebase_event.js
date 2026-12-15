import {doc, setDoc, getDoc, updateDoc, FieldPath} from "firebase/firestore";
import {db} from "./firebase";

// Writes one field below `teams`, e.g. path [team, "pussies", name] or [team, "contacted"];
// pass deleteField() as value to remove it. Only that field changes, so edits others made
// to the event since this page loaded survive. Returns the re-read event.
export const setEventField = async (id, path, value) => {
  await updateDoc(doc(db, `events/${id}`), new FieldPath("teams", ...path), value);
  return getEventDocument(id);
};


export const generateEventDocument = async (id, additionalData) => {

  if (!id) return;

  console.log(`generateEventDocument(${id})`);

  const eventRef = doc(db, `events/${id}`);
  const snapshot = await getDoc(eventRef);

  if (!snapshot.exists()) {
    try {
      await setDoc(eventRef, {
        id,
        ...additionalData
      });
    } catch (error) {
      console.error("Error creating event document.", error);
    }
  }
  return getEventDocument(id);
};

export const getEventDocument = async (id) => {
  if (!id) return null;

  try {
    const eventDocument = await getDoc(doc(db, `events/${id}`));
    return {
      id: id,
      ...(eventDocument.data() || {})
    };
  } catch (error) {
    console.error("Error fetching event.", error);
  }
};