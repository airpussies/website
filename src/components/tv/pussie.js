import { deleteField, serverTimestamp } from "firebase/firestore"
import { setEventField } from "../../lib/firebase_event"
import { matching, saveErrorDetail } from "../../utils/helpers"
import React, { useState } from "react"

const CommentMouseOver = props => {
  const { comment, visible } = props
  const isLongComment = () => {
    return comment.length > 25
  }
  return (
    <>
      {visible && isLongComment() && (
        <div className="notification is-success is-light">
          <b>Kommentar</b> <br /> {comment}
        </div>
      )}
    </>
  )
}

/**
 * render a single pussie for tv
 * with all its fields in one line
 *
 * @param props
 * @returns {JSX.Element}
 * @constructor
 */
export const Pussie = props => {
  const [name, setName] = useState(props.name || "")
  const [state, setState] = useState(props.pussie.state || "yep")
  const [sex, setSex] = useState(matching(props.pussie.sex))
  const [comment, setComment] = useState(props.pussie.comment || "")
  const [accommodation, setAccommodation] = useState(
    props.pussie.accommodation || ""
  )
  const [travel, setTravel] = useState(props.pussie.travel || "")
  const [changed, setChanged] = useState(props.changed || false)
  const [commentsVisible, setCommentsVisible] = useState(false)

  const onChangeHandler = event => {
    const { name, value } = event.currentTarget
    if (name === "state") {
      setState(value)
    } else if (name === "sex") {
      setSex(value)
    } else if (name === "name") {
      setName(value)
    } else if (name === "comment") {
      setComment(value)
    } else if (name === "accommodation") {
      setAccommodation(value)
    } else if (name === "travel") {
      setTravel(value)
    }
    setChanged(true)
  }

  const onSubmitHandler = event => {
    props.onClick(event, {
      name: name,
      entry: {
        state: state,
        sex: sex,
        travel: travel,
        accommodation: accommodation,
        comment: comment,
      },
    })
    setChanged(false)
  }

  const state_to_color = s => {
    if (s === "yep") return "is-success"
    if (s === "maybe") return "is-warning"
    if (s === "perhaps") return "is-warning"
    return "is-danger"
  }

  return (
    <>
      <div className="field is-horizontal">
        <input
          type="text"
          name="name"
          className="input is-small not_so_grey"
          value={name}
          placeholder="name"
          readOnly={!props.allowDisplayNameChange}
          disabled={!props.allowDisplayNameChange}
          onChange={event => onChangeHandler(event)}
        />
        <div className={`select is-small ${state_to_color(state)}`}>
          <select
            name="state"
            aria-label={`Status ${name || "Pickup"}`}
            value={state}
            onChange={event => onChangeHandler(event)}
          >
            <option disabled={true}>Status</option>
            <option value="yep">sicher</option>
            <option value="maybe">wahrscheinlich</option>
            <option value="perhaps">interessiert</option>
            <option value="nope">bin raus</option>
          </select>
        </div>
        <div className={`select is-small`}>
          <select
            name="sex"
            aria-label={`Matching ${name || "Pickup"}`}
            value={sex}
            onChange={event => onChangeHandler(event)}
          >
            <option disabled={true}>Matching</option>
            <option value="none">?</option>
            <option value="female">FMP</option>
            <option value="male">MMP</option>
          </select>
        </div>
        <input
          name="travel"
          type="text"
          className="input is-small"
          value={travel}
          placeholder="An/Abreise"
          onChange={event => onChangeHandler(event)}
        />
        <input
          name="accommodation"
          type="text"
          className="input is-small"
          value={accommodation}
          placeholder="Übernachtung"
          onChange={event => onChangeHandler(event)}
        />
        <input
          name="comment"
          type="text"
          className="input is-small"
          value={comment}
          placeholder="Kommentar"
          onChange={event => onChangeHandler(event)}
          onMouseEnter={() => {
            setCommentsVisible(true)
          }}
          onMouseLeave={() => {
            setCommentsVisible(false)
          }}
          onFocus={() => {
            setCommentsVisible(true)
          }}
          onBlur={() => {
            setCommentsVisible(false)
          }}
        />
        <button
          className="button is-small"
          style={!changed ? { display: "none" } : {}}
          hidden={!changed}
          aria-label="Speichern"
          onClick={event => onSubmitHandler(event)}
        >
          <span className="icon is-small">
            <i className="fas fa-save" />
          </span>
        </button>
        {props.delUser && (
          <button
            className="button is-small"
            aria-label={`Löschen ${name}`}
            onClick={event => {
              if (window.confirm(`Soll '${name}' wirklich gelöscht werden?`)) {
                props.delUser(event, name)
              }
            }}
          >
            <span className="icon is-small">
              <i className="fas fa-trash" />
            </span>
          </button>
        )}
      </div>
      <CommentMouseOver visible={commentsVisible} comment={comment} />
    </>
  )
}

/**
 * render all pussies, sorted by state and name.
 * also render a helper to add the user to the tv, as well as a pickup with
 * a modifiable name.
 *
 * @param props
 * @returns {JSX.Element}
 * @constructor
 */
export const Pussies = props => {
  const { current_user, evnt, team } = props
  const current_team = evnt.teams[team]
  const user_enlisted = new Set(Object.keys(current_team?.pussies || {})).has(
    current_user?.displayName
  )

  // resolves to whether the save went through (errors go to the red box)
  const savePussie = async (name, value) => {
    try {
      await setEventField(evnt.id, [team, "pussies", name], value)
      return true
    } catch (error) {
      props.setError(`Operation fehlgeschlagen. (${error.code})`)
      props.setDetail(saveErrorDetail(error))
      return false
    }
  }
  // existing row: keep the stored fields the row form doesn't know (added_at, added_by)
  const upsertUser = (event, { name, entry }) =>
    savePussie(name, { ...current_team.pussies?.[name], ...entry })
  const refuse = message => {
    props.setError(message)
    props.setDetail(null)
    return false
  }
  // new row (yours or a pickup): rows are keyed by name, so never reuse one
  const addPussie = (event, { name, entry }) => {
    const key = (name || "").trim()
    if (!key) return refuse("Name fehlt. Für deine eigene Zeile: Pussiename im Profil setzen.")
    if (current_team.pussies?.[key]) return refuse(`'${key}' steht schon auf der Liste. Anderer Name?`)
    // ponytail: hidden for now; added_by is what a future lock (security rules) would check
    return savePussie(key, { ...entry, added_at: serverTimestamp(), added_by: current_user?.uid })
  }
  const delUser = (event, name) => savePussie(name, deleteField())
  // a fresh, empty pickup form after each successful add (a refused one keeps the typing)
  const [pickupForm, setPickupForm] = useState(0)
  const addPickup = async (event, data) => {
    if (await addPussie(event, data)) setPickupForm(n => n + 1)
  }

  return (
    <div>
      <h6 className="title is-6">Pussietagonisten</h6>
      {Object.entries(current_team.pussies || {})
        .sort(([n1, d1], [n2, d2]) => {
          const state_to_number = s => {
            switch (s) {
              case "yep":
                return 1
              case "maybe":
                return 2
              case "perhaps":
                return 3
              case "nope":
                return 4
              default:
                return 4
            }
          }
          return (
            state_to_number(d1.state) - state_to_number(d2.state) ||
            n1.localeCompare(n2)
          )
        })
        .map(([player_name, data], i) => (
          <Pussie
            // redraw the row when its data changes (someone else saved it);
            // ponytail: drops unsaved typing in that row, merge per field if that bites
            key={player_name + JSON.stringify(data)}
            allowDisplayNameChange={false}
            name={player_name}
            pussie={data}
            onClick={upsertUser}
            delUser={delUser}
          />
        ))}
      {!user_enlisted && (
        <>
          <br />
          du bist noch nicht dabei <br />
          <Pussie
            pussie={{ sex: current_user?.sex }}
            key={current_user?.displayName}
            allowDisplayNameChange={false}
            name={current_user?.displayName}
            changed={true}
            onClick={addPussie}
          />
        </>
      )}
      <br />
      Pickup hinzufügen <br />
      <Pussie
        key={`pickup-${pickupForm}`}
        allowDisplayNameChange={true}
        pussie={{}}
        name=""
        onClick={addPickup}
      />
    </div>
  )
}
