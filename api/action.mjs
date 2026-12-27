import {makeActionHandler} from '../server/http-boundary.mjs';
import {validateGameAction} from '../server/game-request.mjs';
import {isRoomTextType,validateRoomTextAction} from '../server/room-comms.mjs';
import {getGameService} from '../server/game-db.mjs';
export default {fetch:makeActionHandler(getGameService,input=>isRoomTextType(input?.type)?validateRoomTextAction(input):validateGameAction(input))};
