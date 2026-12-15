import React, {useContext, useEffect, useState} from "react";
import {UserContext} from "../../context/UserProvider";
import {Link} from "gatsby";
import {generateEventDocument, watchEvent} from "../../lib/firebase_event";
import {Event} from "./event";

const Turnierverwaltung = (props) => {

  const {user, isLoading} = useContext(UserContext);
  const [evnt, setEvnt] = useState(null)

  // create the event doc if missing, then follow it: every change, ours or
  // someone else's, arrives here
  useEffect(() => {
    if (isLoading || user === undefined) return;
    let unsubscribe = () => {};
    let closed = false;
    generateEventDocument(props.event_id).then(() => {
      if (!closed) unsubscribe = watchEvent(props.event_id, setEvnt, error => console.error("Error watching event.", error));
    });
    return () => {
      closed = true;
      unsubscribe();
    };
  }, [user, isLoading, props.event_id])

  return (<>
      {
        isLoading || user === undefined ?
          <article className="message is-info">
            <div className="message-body">
              Die Turnierverwaltung steht nur registrierten Nutzern zur Verfügung.
              Zur <Link to="/users/signup/">Registrierung</Link>
            </div>
          </article> :
          <div>
            {evnt !== null && <Event evnt={evnt}/>}
          </div>
      }</>
  )
}

export default Turnierverwaltung;