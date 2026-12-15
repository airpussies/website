import React, {useContext, useEffect, useState} from "react";
import {deleteField} from "firebase/firestore";
import {UserContext} from "../../context/UserProvider";
import {setEventField} from "../../lib/firebase_event";
import {count} from "../../utils/helpers";
import {Pussies} from "./pussie";
import {CreateTeam} from "./teams";

/**
 * render the players required for an event
 * @param props
 * @returns {JSX.Element}
 * @constructor
 */
const PlayersRequired = (props) => {
  const {count, required, label} = props;

  const required_players_to_color = () => {
    if (count / required > 0.9) return "is-success";
    if (count / required > 0.65) return "is-warning";
    return "is-danger";

  };

  return (
    <div className="control">
      <div className="tags has-addons">
        <span className="tag is-dark">{label}</span>
        <span className={`tag ${required_players_to_color()}`}>
          {count}/{required}&nbsp;
          <button
            style={{fontSize: 0.45 + 'rem'}}
            className="button is-small"
            onClick={props.incr}>+</button>
          &nbsp;
          <button
            style={{fontSize: 0.45 + 'rem'}}
            className="button is-small"
            onClick={props.decr}
          >-</button>
        </span>
      </div>
    </div>
  );
};

/**
 *
 * @param props
 * @returns {JSX.Element}
 * @constructor
 */
export const Event = (props) => {
    const {evnt} = props;
    const {user, isLoading} = useContext(UserContext);
    const [myTeams, setMyTeams] = useState(new Set([]))

    const [error, setError] = useState(null);
    const [detail, setDetail] = useState(null);

    useEffect(() => {
      setMyTeams(new Set(user?.teams));
    }, [user]);


    const missingTeams = (myTeams, teamsOfEvent) => {
      return [...myTeams].filter(t => !new Set(teamsOfEvent).has(t));
    };

    const addTeamToEvent = async (team_name) => {
      // nothing chosen, or already there: never overwrite a team's roster with the defaults
      if (!team_name || evnt.teams?.[team_name]) return;
      try {
        await setEventField(evnt.id, [team_name], {
          contacted: false,
          spot_confirmed: false,
          fee_payed: false,
          required_female: 5,
          required_male: 5,
          pussies: {}
        });
      } catch (error) {
        const {code, message} = error;
        setError(`Event konnte nicht gespeichert werden. (${code})`);
        setDetail(message);
      }
    };

    // no roles: anyone could wipe a roster, so only empty teams can be removed
    const hasPlayers = team => Object.keys(team.pussies || {}).length > 0;

    const removeTeam = team => {
      if (window.confirm(`Team '${team}' aus diesem Turnier entfernen?`)) save([team], deleteField());
    };

    const save = async (path, value) => {
      try {
        await setEventField(evnt.id, path, value)
      } catch (error) {
        const {code, message} = error;
        setError(`Event konnte nicht gespeichert werden. (${code})`);
        setDetail(message);
      }
    };

    const renderTeams = <div>
      {error !== null && (
        <article className="message is-danger">
          <div className="message-header">
            <p style={{margin: 0}}>{error}</p>
            <button className="delete" aria-label="delete"
                    onClick={() => {
                      setError(null);
                      setDetail(null);
                    }}/>
          </div>
          <div className="message-body">{detail}</div>
        </article>
      )}
      {Object.entries(evnt.teams || {})
        .sort(([t1, v1],[t2, v2])=> t1.localeCompare(t2))
        .map(([team, value], i) =>
        <div key={team} className={"box is-full"}>
          <div className="level is-mobile mb-3">
            <h4 className="title is-5 mb-0">{team}</h4>
            <button className="button is-small is-white"
                    aria-label={`Team ${team} entfernen`}
                    disabled={hasPlayers(value)}
                    title={hasPlayers(value) ? "Nur Teams ohne Spieler:innen können entfernt werden" : "Team entfernen"}
                    onClick={() => removeTeam(team)}>
              <span className="icon is-small"><i className="fas fa-trash"/></span>
            </button>
          </div>
          <div className="field is-grouped is-grouped-multiline">
            <div className="control">
              <div className="tags has-addons">
                <span className="tag is-dark">kontaktiert?</span>
                <span
                  className={"tag " + (value.contacted ? "is-primary" : "is-danger")}>{value.contacted ? 'yep' : 'nope'}&nbsp;
                  <input type="checkbox" checked={value.contacted}
                         onChange={() => save([team, "contacted"], !value.contacted)}/></span>
              </div>
            </div>
            <div className="control">
              <div className="tags has-addons">
                <span className="tag is-dark">Spot sicher?</span>
                <span
                  className={"tag " + (value.spot_confirmed ? "is-primary" : "is-danger")}>{value.spot_confirmed ? 'yep' : 'nope'}&nbsp;
                  <input type="checkbox" checked={value.spot_confirmed}
                         onChange={() => save([team, "spot_confirmed"], !value.spot_confirmed)}/></span>
              </div>
            </div>
            <div className="control">
              <div className="tags has-addons">
                <span className="tag is-dark">Team fee Bezahlt?</span>
                <span
                  className={"tag " + (value.fee_payed ? "is-primary" : "is-danger")}>{value.fee_payed ? 'yep' : 'nope'}&nbsp;
                  <input type="checkbox" checked={value.fee_payed}
                         onChange={() => save([team, "fee_payed"], !value.fee_payed)}/></span>
              </div>
            </div>
            <PlayersRequired
              count={count(Object.values(value.pussies).filter(x => x.state === 'yep').map((x) => x.sex), 'female')}
              required={value.required_female} label="FMP"
              incr={() => save([team, "required_female"], value.required_female + 1)}
              decr={() => save([team, "required_female"], Math.max(value.required_female - 1, 0))}
            />
            <PlayersRequired
              count={count(Object.values(value.pussies).filter(x => x.state === 'yep').map((x) => x.sex), 'male')}
              required={value.required_male} label="MMP"
              incr={() => save([team, "required_male"], value.required_male + 1)}
              decr={() => save([team, "required_male"], Math.max(value.required_male - 1, 0))}
            />

          </div>
          {!isLoading && evnt !== undefined ?
            <Pussies
              evnt={evnt}
              team={team}
              current_user={user}
              setError={setError}
              setDetail={setDetail}
            /> : <>Loading</>}
        </div>
      )}
    </div>

    return (<> {isLoading ? <>Loading</> : <>
        {renderTeams}
        <CreateTeam missingTeams={missingTeams(myTeams, Object.keys(evnt.teams || {}))} addTeam={addTeamToEvent}/>
      </>}
      </>
    )
  }
;