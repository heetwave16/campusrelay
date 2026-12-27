import {boardAction} from '../peer-data.js'
export function registerActions(actions) {
  actions.register({...boardAction(),availability:'bridge',callerOrigins:['https://campusrelay-alpha.vercel.app']})
}
