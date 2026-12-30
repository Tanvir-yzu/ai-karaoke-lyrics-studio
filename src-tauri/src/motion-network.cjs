// The local capture server uses loopback. Refuse outbound TCP even when
// libraries ignore proxy environment variables. Not an OS security boundary.
const { Socket } = require("node:net");
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const arg = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof arg === "object" ? arg.host :
    typeof args[1] === "string" ? args[1] : undefined;
  if (host && !["localhost","127.0.0.1","::1","[::1]"].includes(host))
    throw new Error("Motion Studio requires offline rendering");
  return connect.apply(this,args);
};
