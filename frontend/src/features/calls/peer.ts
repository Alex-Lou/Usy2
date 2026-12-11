/**
 * The connection between the two phones (WebRTC): the sound and the image go straight from one
 * to the other (or through our relay), encrypted. The caller offers, the one called answers;
 * an audio and a video channel are opened from the start, so the camera turns on and off later
 * without connecting again (its track is swapped in or out).
 */
export interface Peer {
  local: MediaStream;
  remote: MediaStream;
  /** Caller: the offer to send. */
  offer(): Promise<string>;
  /** Called: the answer to the caller's offer. */
  answer(offer: string): Promise<string>;
  /** Caller: the called phone's answer. */
  accept(answer: string): Promise<void>;
  /** Caller, the connection lost (a network change): a new offer, to find a new path between the phones. */
  restart(): Promise<string>;
  /** A network path from the other phone (kept until the other one's description is known). */
  addIce(candidate: string): Promise<void>;
  setMuted(muted: boolean): void;
  /** @return whether the camera is on now (off when it could not be opened) */
  setCamera(on: boolean): Promise<boolean>;
  flipCamera(): Promise<void>;
  close(): void;
}

interface Options {
  iceServers: RTCIceServer[];
  video: boolean;
  /** A network path of this phone, for the other one. */
  onIce: (candidate: string) => void;
  /** connected, disconnected, failed… (RTCPeerConnection.connectionState) */
  onState: (state: RTCPeerConnectionState) => void;
}

/**
 * The camera asked for: required (exact), since a plain wish is ignored by some phones' web view,
 * which then open the back camera at the start of a video call; only a phone that cannot honour
 * it (no such camera) gets the wish instead.
 */
async function camera(facingMode: "user" | "environment"): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: facingMode } } });
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotAllowedError") throw e; // refused: asking again changes nothing
    return navigator.mediaDevices.getUserMedia({ video: { facingMode } });
  }
}

/** Opens the microphone (and the camera for a video call) first: Android asks here. */
export async function createPeer({ iceServers, video, onIce, onState }: Options): Promise<Peer> {
  const local = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (video) {
    try {
      local.addTrack((await camera("user")).getVideoTracks()[0]); // the front camera, as in a mirror
    } catch (e) {
      local.getTracks().forEach((t) => t.stop());
      throw e;
    }
  }
  const remote = new MediaStream();
  const pc = new RTCPeerConnection({ iceServers });
  let facing: "user" | "environment" = "user";
  const early: RTCIceCandidateInit[] = []; // paths that came before the other one's description

  pc.onicecandidate = (e) => e.candidate && onIce(JSON.stringify(e.candidate));
  pc.onconnectionstatechange = () => onState(pc.connectionState);
  pc.ontrack = (e) => remote.addTrack(e.track);

  const audioTrack = local.getAudioTracks()[0];
  const sender = (kind: "audio" | "video") => pc.getTransceivers().find((t) => t.receiver.track.kind === kind)?.sender;
  const videoTrack = () => local.getVideoTracks()[0] ?? null;
  const flushIce = async () => {
    for (const candidate of early.splice(0)) await pc.addIceCandidate(candidate);
  };

  return {
    local,
    remote,
    async offer() {
      pc.addTransceiver(audioTrack, { direction: "sendrecv", streams: [local] });
      pc.addTransceiver(videoTrack() ?? "video", { direction: "sendrecv", streams: [local] });
      await pc.setLocalDescription(await pc.createOffer());
      return JSON.stringify(pc.localDescription);
    },
    async answer(offer) {
      await pc.setRemoteDescription(JSON.parse(offer) as RTCSessionDescriptionInit);
      for (const t of pc.getTransceivers()) t.direction = "sendrecv";
      await sender("audio")?.replaceTrack(audioTrack);
      await sender("video")?.replaceTrack(videoTrack());
      await pc.setLocalDescription(await pc.createAnswer());
      await flushIce();
      return JSON.stringify(pc.localDescription);
    },
    async accept(answer) {
      if (pc.signalingState !== "have-local-offer") return; // an answer already taken (sent twice)
      await pc.setRemoteDescription(JSON.parse(answer) as RTCSessionDescriptionInit);
      await flushIce();
    },
    async restart() {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart: true }));
      return JSON.stringify(pc.localDescription);
    },
    async addIce(candidate) {
      const init = JSON.parse(candidate) as RTCIceCandidateInit;
      if (pc.remoteDescription) await pc.addIceCandidate(init);
      else early.push(init);
    },
    setMuted(muted) {
      audioTrack.enabled = !muted;
    },
    async setCamera(on) {
      const current = videoTrack();
      if (!on) {
        current?.stop();
        if (current) local.removeTrack(current);
        await sender("video")?.replaceTrack(null);
        return false;
      }
      if (current) return true;
      try {
        const track = (await camera(facing)).getVideoTracks()[0];
        local.addTrack(track);
        await sender("video")?.replaceTrack(track);
        return true;
      } catch {
        return false; // no camera, or not allowed
      }
    },
    async flipCamera() {
      const current = videoTrack();
      if (!current) return;
      facing = facing === "user" ? "environment" : "user";
      current.stop(); // one camera at a time on most phones
      local.removeTrack(current);
      const track = (await camera(facing)).getVideoTracks()[0];
      local.addTrack(track);
      await sender("video")?.replaceTrack(track);
    },
    close() {
      local.getTracks().forEach((t) => t.stop());
      pc.close();
    },
  };
}
