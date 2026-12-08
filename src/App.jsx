import { useEffect, useRef, useState } from "react";
import "./App.css";
import { randomScrambleForEvent } from "cubing/scramble";
import "cubing/twisty";
import { createPortal } from "react-dom";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signOut, getRedirectResult } from "firebase/auth";
import { start, cancel, onUrl } from "@fabianlars/tauri-plugin-oauth";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getDoc, setDoc, doc, getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAYX9Go9AUwXBxC0KZEmRQ7fMqZc-v_rDg",
  authDomain: "kuber-timer.firebaseapp.com",
  projectId: "kuber-timer",
  storageBucket: "kuber-timer.firebasestorage.app",
  messagingSenderId: "466232504822",
  appId: "1:466232504822:web:8f25b7402e388d0fb3d7d7",
  measurementId: "G-NR975X955G"
};

//So basically the firebase part is ai because idk how to use especially cridentials port and networking things
const firebaseApp = initializeApp(firebaseConfig);
const firebaseAuth = getAuth(firebaseApp)
const firestoreDb = getFirestore(firebaseApp)

const CLIENT_ID = "466232504822-7jeu3b1mhojhtl7avt1s1vil3easdelk.apps.googleusercontent.com"
const CLIENT_SECRET = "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"

const base64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const authProvider = new GoogleAuthProvider()

const rawData = localStorage.getItem('data');
let sessions = rawData == null? {"1": {"333": []}} : JSON.parse(rawData)
if (!sessions) sessions = {"1": {"333": []}}

let timer_held_down = false
let time_on_timer = 0;
let time_ms = 0
let time_secs = 0
let time_mins = 0
let start_time = 0
let held_down_start = 0
let timer_color = "black"
let timer_text = "0.00"
let start_timer = false
let is_timing = false
let isKeyDown = false
let key_event = null
let was_timing = false
let selected_cube = "333"
let panel_diaplay = "block"
let time_info = null
let selected_session = Object.keys(sessions)[0]
let scrambles = {
  "333": [],
  "333oh": [],
  "333bf": [],
  "222": [],
  "444": [],
  "444bf": [],
  "555": [],
  "555bf": [],
  "666": [],
  "777": [],
  "clock": [],
  "minx": [],
  "pyram": [],
  "skewb": [],
  "sq1": []
};
const EVENT_TO_PUZZLE = {
  "222": "2x2x2",
  "333": "3x3x3",
  "333oh": "3x3x3",
  "333bf": "3x3x3",
  "333fm": "3x3x3",
  "444": "4x4x4",
  "444bf": "4x4x4",
  "555": "5x5x5",
  "555bf": "5x5x5",
  "666": "6x6x6",
  "777": "7x7x7",
  "pyram": "pyraminx",
  "minx": "megaminx",
  "skewb": "skewb",
  "sq1": "square1",
  "clock": "clock",
};

/** @type {import('firebase/auth').User | null} */
let logged_in_user = null


const isTauri = "__TAURI_INTERNALS__" in window


function App() {
  const [timerColor, setTimerColor] = useState(timer_color)
  const [timerText, setTimerText] = useState(timer_text)
  const [selectedCube, setSelectedCube] = useState(selected_cube)
  const [scramble, setScramble] = useState("")
  const [scramblesArray, setScramblesArray] = useState(scrambles)
  const selectedCubeRef = useRef("333")
  const panelsDisplay = useRef(panel_diaplay)
  const playerRef = useRef(null)
  const [timeInfo, setTimeInfo] = useState(time_info)
  const [selectedSession, setSelectedSession] = useState(selected_session)
  const [loggedInUser, setLoggedInUser] = useState(logged_in_user)

  async function waitForCode(redirectUri, challenge) {
  let unlisten;
    const codePromise = new Promise((resolve, reject) => {
      onUrl((url) => {
        const p = new URL(url).searchParams;
        unlisten?.();
        p.get("code") ? resolve(p.get("code")) : reject(new Error(p.get("error")));
      }).then((u) => (unlisten = u));
    });

    await openUrl(
      "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          client_id: CLIENT_ID,
          redirect_uri: redirectUri,
          response_type: "code",
          scope: "openid email profile",
          code_challenge: challenge,
          code_challenge_method: "S256",
        })
    );
    return codePromise;
  }

  const signInWithGooglePopup = () => {
    signInWithPopup(firebaseAuth, authProvider)
    .then((result) => {
      const cridentials = GoogleAuthProvider.credentialFromResult(result)
      const token = cridentials.token

      const user = result.user
      logged_in_user = user
      setLoggedInUser(logged_in_user)
    })
    .catch((error) => {
      const errorCode = error.code
      const errorMessage = error.message

      console.error(errorMessage)
    })
  }

  async function signInWithGoogleCridentials(){
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = base64url(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
    );

    const port = await start({ response: "You can close this window." });
    const redirectUri = `http://127.0.0.1:${port}`;

    let code;
    try {
      code = await waitForCode(redirectUri, challenge);
    } catch (e) {
      console.error("auth step failed:", e);
      throw e;
    } finally {
      try {await cancel(port);} catch{}
    }

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });
    const { id_token, access_token } = await res.json();

    const cred = GoogleAuthProvider.credential(id_token, access_token);
    signInWithCredential(firebaseAuth, cred).then((result) => {
      const user = result.user
      logged_in_user = user
      setLoggedInUser(logged_in_user)
    }).catch((error) => {
      const errorCode = error.code
      const errorMessage = error.message

      console.error(errorMessage)
    })
  }


  selectedCubeRef.current = selectedCube;

  async function generateScramble(event) {
    const randomScramble = await randomScrambleForEvent(event)
    scrambles[event].push(randomScramble.toString())
    setScramblesArray(structuredClone(scrambles))
  }

  // Changes the cube visualization settings
  useEffect(() => {
    if (playerRef.current){
      playerRef.current.puzzle = EVENT_TO_PUZZLE[selectedCubeRef.current]
      playerRef.current.alg = scramble
      playerRef.current.visualization = "2D"
    }
  }, [selectedCube, scramble])

  // Sets the current scramble
  useEffect(() => {
    setScramble(scrambles[selectedCubeRef.current][0])
    if(scramblesArray[selectedCubeRef.current].length < 10){
      generateScramble(selectedCubeRef.current)
    }
  }, [selectedCube, scramblesArray])

  // For later to add agv calcs
  function handleNewTimes(time, event, session){
    if (!sessions[session][event]){
      sessions[session][event] = [{
        "time": time,
        "scramble": scrambles[selectedCubeRef.current][0],
        "penalty": "None",
        "mo3": "_",
        "avg5": "_",
        "av12": "_"
      }]
    }else{
      sessions[session][event].push({
        "time": time,
        "scramble": scrambles[selectedCubeRef.current][0],
        "penalty": "None",
        "mo3": "_",
        "avg5": "_",
        "av12": "_"
      })
    }
    calculate_avgs(event, sessions[session][event].length-1, session)
  }

  // To generate the time table
  function generateTable(){
    localStorage.setItem("data", JSON.stringify(sessions))
    let rows = []
    rows.push(
      <tr scope="row" key="header" id="table-head">
        <td>solve</td>
        <td>time</td>
        <td>mo3</td>
      </tr>
    )
    for (let index=0; index < sessions[selected_session][selectedCubeRef.current].length; index++){
      const timeIndex = sessions[selected_session][selectedCubeRef.current].length-1-index
      const time = sessions[selected_session][selectedCubeRef.current][timeIndex].time

      const time_ms = Math.floor((time % 1000)/10)
      const time_secs = Math.floor((time/1000)%60)
      const time_mins = Math.floor(time/60000)
      const timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms)
      rows.push(
        <tr data-key={timeIndex} onClick={() => {
          showTimeInfo(selectedCubeRef.current, timeIndex, selectedSession)
        }}>
          <td class="row_header">{timeIndex+1}</td>
          <td>{timer_text}</td>
          <td>{sessions[selected_session][selectedCubeRef.current][timeIndex].mo3}</td>
        </tr>
      )
    }

    return rows
  }

  function calculate_avgs(event, index, session){
    const times = sessions[session][event]
    if (times.length <= index) return console.error("Index is not in the array")

    // mo3
    if (index>=2){
      if (times[index].penalty == "DNF" || times[index-1].penalty == "DNF" || times[index-2].penalty == "DNF") times[index]["mo3"] = "DNF"
      else{
        const times_array = []
        for (let i=index; i>=index-2; i--) times_array.push(times[i].time)

        const time = (times_array.reduce((a, b) => a+b, 0))/3
        const time_ms = Math.floor((time % 1000)/10)
        const time_secs = Math.floor((time/1000)%60)
        const time_mins = Math.floor(time/60000)
        times[index]["mo3"] = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms)
      }
    }else{
      times[index]["mo3"] = "_"
    }
  }

  //handles login click
  function onLoginClick(){
    if (isTauri){
      signInWithGoogleCridentials()
      return
    }
    signInWithGooglePopup()
  }

  //generates the sessions options
  function generateSessionsOption(){
    let options = []
    for (let index=0; index<Object.keys(sessions).length; index++){
      const session_name = Object.keys(sessions)[index]
      options.push(
        <option value={session_name}>{session_name}</option>
      )
    }
    options.push(
      <option value="delete">Delete this session...</option>
    )
    options.push(
      <option value="new">New session...</option>
    )
    return options
  }

  function changedSession(new_session){
    let _local_new_session = ""
    switch(new_session.target.value){
      case "new":
        const session_name = prompt("New session name")
        if (!session_name) {
          _local_new_session = selectedSession
          break
        }
        if (session_name in sessions){
          alert("Session already exists")
          _local_new_session = session_name
          break
        }
        sessions[session_name] =  {"333": []}
        _local_new_session = session_name
        break
      case "delete":
        if ((Object.keys(sessions)).length <= 1){
          alert("Only this session exists")
          _local_new_session = selectedSession
          break
        }
        if(!confirm("Delete this session")){
          _local_new_session = selectedSession
          break
        }
        delete sessions[selectedSession]
        _local_new_session = Object.keys(sessions)[0]
        break
      default:
        _local_new_session = new_session.target.value
    }
    selected_session = _local_new_session
    setSelectedSession(selected_session)
    for (let session = 0; session < Object.keys(sessions).length; session++){
      for (let cube = 0; cube < Object.keys(EVENT_TO_PUZZLE).length; cube++){
          if(!sessions[Object.keys(sessions)[session]][Object.keys(EVENT_TO_PUZZLE)[cube]]){
            sessions[Object.keys(sessions)[session]][Object.keys(EVENT_TO_PUZZLE)[cube]] = []
          }
        }
      }
  }

  // deleted time
  function deleteTime(event, index, session){
    if (!confirm(`Remove time ${index+1} from ${event}?`)) return
    sessions[session][event].splice(index, 1)

    time_info = null
    setTimeInfo(null)
  }

  async function handleImport(){
    if (!loggedInUser) {console.error("No user signed in"); return}
    if (!confirm("Are you sure you want to import data from google to your device? This will overwrite your data")) return
    const snap = await getDoc(doc(firestoreDb, "users", loggedInUser?.uid))
    if (!snap.exists()) return alert("No cloud data found")
    sessions = snap.data()
    localStorage.setItem("data", JSON.stringify(sessions))
    alert("Cloud data imported")
  }

  async function handleExport(){
    if (!loggedInUser) {console.error("No user signed in"); return}
    if (!confirm("Are you sure you want to export the data to google from your device? This will overwrite your cloud save")) return
    await setDoc(doc(firestoreDb, "users", loggedInUser?.uid), sessions)
    alert("Data exported")
  }

  async function onLogoutClick(){
    await signOut(firebaseAuth)
  }

  // login container
  function handleLoginContainer(){
    if (loggedInUser == null) return(
      <div id="login-container" style={{
        display: panelsDisplay.current
      }}>
        <button onClick={() => {
          onLoginClick()
        }} id="login-button"><img src="src/Sign in with Google.png" /> Login with google</button>
      </div>
    )
    return(
      <div id="login-container" style={{
        display: panelsDisplay.current
      }}>
        <button onClick={() => {
          onLogoutClick()
        }} id="login-button"><img src="src/Sign in with Google.png" /> Logout from google</button>
        <button onClick={() => {
          handleImport()
        }} id="import-button">Import</button>
        
        <button onClick={() => {
          handleExport()
        }} id="export-button">Export</button>
      </div>
    )
  }

  // Add dnf
  function addDnf(event, index, session){
    sessions[session][event][index].penalty = "DNF"
    const timeRow = document.querySelector(`#times table tr[data-key="${index}"]`)

    timeRow.cells[1].textContent = "DNF"

    time_info = null
    setTimeInfo(null)
  }

  // Add dnf
  function addPlus2(event, index, session){
    sessions[session][event][index].penalty = "+2"
    const timeRow = document.querySelector(`#times table tr[data-key="${index}"]`)

    const time = sessions[session][event][index].time+2000
    const time_ms = Math.floor((time % 1000)/10)
    const time_secs = Math.floor((time/1000)%60)
    const time_mins = Math.floor(time/60000)

    timeRow.cells[1].textContent = (timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms)) + "+"

    time_info = null
    setTimeInfo(null)
  }

  //Removes penalty
  function removePenalty(event, index, session){
    sessions[session][event][index].penalty = "None"
    const timeRow = document.querySelector(`#times table tr[data-key="${index}"]`)

    const time = sessions[session][event][index].time
    const time_ms = Math.floor((time % 1000)/10)
    const time_secs = Math.floor((time/1000)%60)
    const time_mins = Math.floor(time/60000)

    timeRow.cells[1].textContent = (timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms))

    time_info = null
    setTimeInfo(null)
  }

  // To show the time info with the option to delete
  function showTimeInfo(event, index, session){
    let time = sessions[session][event][index].time 
    if (sessions[session][event][index].penalty == "+2") time += 2000
    const scramble = sessions[session][event][index].scramble
    const time_ms = Math.floor((time % 1000)/10)
    const time_secs = Math.floor((time/1000)%60)
    const time_mins = Math.floor(time/60000)
    let timer_text
    switch (sessions[session][event][index].penalty){
      case "None":
        timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms)
        break
      case "+2":
        timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms + "+")
        break
      case "DNF":
        timer_text = "DNF"
        break
      default:
        timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms)
    }

    time_info = {"time": timer_text, "scramble": scramble, "index": index, "event": event, "penalty": sessions[session][event][index].penalty, "session": session}
    setTimeInfo(time_info)
  }


  // Handles click down
  function handleDown(event){
    if(!event) return
    if(time_info) return
    if(event.cancalable) event.preventDefault()
    const isKeyboard = event.type.startsWith('key') && event.key === " "
    const isPointer = event.type.startsWith('pointer')
    if (isKeyboard || (isPointer && event.button != 2)){
      if (was_timing){
        timer_held_down = true
        is_timing = false
        start_timer = false
        timer_color = "--font-color-main"
        setTimerColor("--font-color-main")
        panel_diaplay = "block"
        panelsDisplay.current = panel_diaplay
      }
      else if (timer_held_down === false){
        timer_held_down = true
        timer_color = "--timer-color-held"
        setTimerColor("--timer-color-held")
        held_down_start = Date.now()
        is_timing = false
        start_timer = false
        panel_diaplay = "block"
        panelsDisplay.current = panel_diaplay
      }
      else{
        if(Date.now()-held_down_start >= 500)
          if (timer_held_down){
            timer_color = "--timer-color-ready"
            setTimerColor("--timer-color-ready")
            start_timer = true
          }
        }
      }
    }
    
    // handles click up
    function handleUp(event){
      if(!event) return
      if(timeInfo) return
      const isKeyboard = event.key != null && event.type.startsWith('key') && event.key === " "
      const isPointer = event.type.startsWith('pointer')
      if (isKeyboard || (isPointer && event.button != 2)){
        if (timer_held_down === true){
          timer_held_down = false
          timer_color = "--font-color-main"
          setTimerColor("--font-color-main")
          if (start_timer){
            is_timing = true
            start_timer = false
            start_time = Date.now()
            was_timing = true
            panel_diaplay = "none"
            panelsDisplay.current = panel_diaplay
          }
          else{
            if (was_timing){
              handleNewTimes(time_on_timer, selectedCubeRef.current, selected_session)
              scrambles[selectedCubeRef.current].shift()
              setScramblesArray(structuredClone(scrambles))
              generateScramble(selectedCubeRef.current)
              was_timing = false
            }
            timer_held_down = false
          }
        }
      }
    }
  useEffect(() => {
    for (let session = 0; session < Object.keys(sessions).length; session++){
      for (let cube = 0; cube < Object.keys(EVENT_TO_PUZZLE).length; cube++){
          if(!sessions[Object.keys(sessions)[session]][Object.keys(EVENT_TO_PUZZLE)[cube]]){
            sessions[Object.keys(sessions)[session]][Object.keys(EVENT_TO_PUZZLE)[cube]] = []
          }
          for (let i=0; i<sessions[Object.keys(sessions)[session]][Object.keys(EVENT_TO_PUZZLE)[cube]].length; i++) calculate_avgs(Object.keys(EVENT_TO_PUZZLE)[cube], i, Object.keys(sessions)[session])
        }
      }
  }, [selectedSession])

  useEffect(() => {
    const timer_runner = setInterval(() => {
      if (is_timing === true){
        time_on_timer = Date.now() - start_time
        time_ms = Math.floor((time_on_timer % 1000)/10)
        time_secs = Math.floor((time_on_timer/1000)%60)
        time_mins = Math.floor(time_on_timer/60000)
        timer_text = (time_mins > 0? (time_mins + ":"): "")+ time_secs + "." + (time_ms < 10? ("0"+time_ms):time_ms)
        setTimerText(timer_text)
      }
    }, 10);
    const check_click = setInterval(() => {
      if (isKeyDown) handleDown(key_event)
      else handleUp(key_event)
    }, 1)
    for (let cube = 0; cube < 3; cube++){
      const keys = Object.keys(scrambles)
      Promise.all(keys.map(event => generateScramble(event)))
    }
    addEventListener("keydown", event => {
      event.preventDefault()
      isKeyDown = true
      key_event = event
    })
    addEventListener("keyup", event => {
      event.preventDefault()
      isKeyDown = false
      key_event = event
    })
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) =>{
      logged_in_user = user
      setLoggedInUser(logged_in_user)
    })

    return() => unsubscribe()
  }, [])
  return (
    <main className="container" style={{ width: '100vw', height: '100vh', boxSizing: 'border-box' }}>
      <div id="scramble" style={{
        display: panelsDisplay.current === "block"? "flex" : "none"
      }}>
        <select tabIndex={-1} name="Cube" id="cube-selector" value={selectedCube} onChange={e => {
          selected_cube = e.target.value
          setSelectedCube(selected_cube)
        }}>
          <option value="333">3x3x3</option>
          <option value="222">2x2x2</option>
          <option value="444">4x4x4</option>
          <option value="555">5x5x5</option>
          <option value="666">6x6x6</option>
          <option value="777">7x7x7</option>
          <option value="clock">Clock</option>
          <option value="minx">Megaminx</option>
          <option value="pyram">Pyraminx</option>
          <option value="skewb">Skewb</option>
          <option value="sq1">Square-1</option>
        </select>
        <p>{scramble}</p>
        <p style={{
          fontSize:"12px"
        }}>Hold space or hold the screen to start the timer</p>
      </div>
      <div id="scramble-view" style={{
        display: panelsDisplay.current
      }}>
        <twisty-player id="twisty-player"
          ref={playerRef}
          visualization="2D"
          background="none"
          control-panel="none" 
        />  
      </div>
      <div id="times-container" style={{
        display: panelsDisplay.current
      }}>
        <select tabIndex={-1} name="session" id="session-selsctor" value={selectedSession} onChange={(new_session) => {
          changedSession(new_session)
        }}>
          {generateSessionsOption()}
        </select>
        <div id="times">
          <table>
            {generateTable()}
          </table>
        </div>
      </div>
      {handleLoginContainer()}
      <div id="timer-container" onPointerUp={event => {
        isKeyDown = false
        key_event = event
      }}
      onPointerDown={event => {
        isKeyDown = true
        key_event = event
      }}>
        <h1 id="timer-time" style={
          {color: `var(${timerColor})`}
        }>{timerText}</h1>
      </div>
      {
        timeInfo &&
        createPortal(
          <div id="overlay">
            <button onClick={() => {
              time_info = null
              setTimeInfo(null)
              }} id="close-overlay">X</button>
            <h1>Time: {timeInfo.time}</h1>
            <p>scramble:</p>
            <p id="scramble-overlay">{timeInfo.scramble}</p>
            <div id="manage-time">
              <button className="time-manager" onClick={(e) => {
                e.stopPropagation()
                deleteTime(timeInfo.event, timeInfo.index, timeInfo.session)
              }}>X</button>
              <button className="time-manager" onClick={(e) => {
                e.stopPropagation()
                removePenalty(timeInfo.event, timeInfo.index, timeInfo.session)
              }}>Ok</button>
              <button className="time-manager" onClick={(e) => {
                e.stopPropagation()
                addPlus2(timeInfo.event, timeInfo.index, timeInfo.session)
              }}>+2</button>
              <button className="time-manager" onClick={(e) => {
                e.stopPropagation()
                addDnf(timeInfo.event, timeInfo.index, timeInfo.session)
              }}>DNF</button>
            </div>
          </div>
          , document.body
        )
      }
    </main>
  );
}

export default App;
