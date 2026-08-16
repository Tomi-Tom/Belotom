/**
 * Ce que le paquet serveur offre à qui veut l'héberger.
 *
 * Séparé de `index.ts`, qui lance un processus : un Worker n'ouvre pas de port,
 * il importe ces pièces et les branche à son propre transport. Rien ici ne
 * dépend d'Express, de Socket.IO ni d'un serveur HTTP.
 */

export { RoomError, RoomManager, type Emitter } from './rooms.js';
export { Hub, type HubSession, type HubSocket } from './hub.js';
