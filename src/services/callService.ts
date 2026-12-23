import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CallSignalingSession,
  CallStatus,
  CallType,
  IceCandidatePayload,
  UserProfile,
} from '../types/rise';
import { auth, db } from './firebase';

function tsToMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof (ts as { toMillis?: () => number })?.toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function omitUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function parseCallDoc(id: string, data: Record<string, unknown>): CallSignalingSession | null {
  if (!data || typeof data.callerId !== 'string' || typeof data.calleeId !== 'string') {
    return null;
  }
  const offerRaw = data.offer as { type?: unknown; sdp?: unknown } | undefined;
  if (!offerRaw || typeof offerRaw.sdp !== 'string') {
    return null;
  }
  const answerRaw = data.answer as { type?: unknown; sdp?: unknown } | undefined;

  return {
    id,
    callerId: String(data.callerId),
    callerName: typeof data.callerName === 'string' ? data.callerName : undefined,
    callerUsername: typeof data.callerUsername === 'string' ? data.callerUsername : undefined,
    callerAvatarUrl: typeof data.callerAvatarUrl === 'string' ? data.callerAvatarUrl : undefined,
    callerAvatarColor:
      typeof data.callerAvatarColor === 'string' ? data.callerAvatarColor : undefined,
    calleeId: String(data.calleeId),
    calleeName: typeof data.calleeName === 'string' ? data.calleeName : undefined,
    calleeUsername: typeof data.calleeUsername === 'string' ? data.calleeUsername : undefined,
    calleeAvatarUrl: typeof data.calleeAvatarUrl === 'string' ? data.calleeAvatarUrl : undefined,
    calleeAvatarColor:
      typeof data.calleeAvatarColor === 'string' ? data.calleeAvatarColor : undefined,
    participantIds: Array.isArray(data.participantIds)
      ? (data.participantIds as string[])
      : [String(data.callerId), String(data.calleeId)].sort(),
    callType: data.callType === 'video' ? 'video' : 'audio',
    status: (['ringing', 'connected', 'declined', 'ended', 'missed'].includes(
      String(data.status)
    )
      ? String(data.status)
      : 'ringing') as CallStatus,
    offer: {
      type: 'offer',
      sdp: offerRaw.sdp,
    },
    answer:
      answerRaw && typeof answerRaw.sdp === 'string'
        ? { type: 'answer', sdp: answerRaw.sdp }
        : undefined,
    endedBy: typeof data.endedBy === 'string' ? data.endedBy : undefined,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

class CallService {
  createCallId(): string {
    return doc(collection(db, 'calls')).id;
  }

  async createCallOffer(params: {
    callId: string;
    caller: UserProfile;
    callee: UserProfile;
    callType: CallType;
    offer: RTCSessionDescriptionInit;
  }): Promise<void> {
    const { callId, caller, callee, callType, offer } = params;
    if (!callId || !caller.id || !callee.id || caller.id === callee.id || !offer.sdp) {
      throw new Error('Invalid call signaling parameters.');
    }
    const participantIds = [caller.id, callee.id].sort();

    await setDoc(
      doc(db, 'calls', callId),
      omitUndefined({
        id: callId,
        callerId: caller.id,
        callerName: (caller.displayName || caller.username || 'Rise User').slice(0, 60),
        callerUsername: (caller.username || 'user').slice(0, 40),
        callerAvatarUrl: caller.avatarUrl ? caller.avatarUrl.slice(0, 2048) : undefined,
        callerAvatarColor: caller.avatarColor ? caller.avatarColor.slice(0, 20) : undefined,
        calleeId: callee.id,
        calleeName: (callee.displayName || callee.username || 'Rise User').slice(0, 60),
        calleeUsername: (callee.username || 'user').slice(0, 40),
        calleeAvatarUrl: callee.avatarUrl ? callee.avatarUrl.slice(0, 2048) : undefined,
        calleeAvatarColor: callee.avatarColor ? callee.avatarColor.slice(0, 20) : undefined,
        participantIds,
        callType,
        status: 'ringing',
        offer: {
          type: 'offer',
          sdp: offer.sdp.slice(0, 65535),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  async acceptCallWithAnswer(
    callId: string,
    answer: RTCSessionDescriptionInit
  ): Promise<void> {
    if (!callId || !answer.sdp) {
      throw new Error('Invalid WebRTC answer.');
    }
    await updateDoc(doc(db, 'calls', callId), {
      answer: {
        type: 'answer',
        sdp: answer.sdp.slice(0, 65535),
      },
      status: 'connected',
      updatedAt: serverTimestamp(),
    });
  }

  async updateCallStatus(
    callId: string,
    status: 'declined' | 'ended' | 'missed',
    endedByUserId: string
  ): Promise<void> {
    if (!callId || !endedByUserId || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'calls', callId), {
        status,
        endedBy: endedByUserId,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Call may already be in a terminal state ('ended' / 'declined' / 'missed')
    }
  }

  async addIceCandidate(
    callId: string,
    role: 'caller' | 'callee',
    senderId: string,
    candidate: RTCIceCandidate
  ): Promise<void> {
    if (!callId || !senderId || !candidate.candidate || !auth.currentUser) return;
    const subCol = role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
    const candRef = doc(collection(db, 'calls', callId, subCol));
    try {
      await setDoc(candRef, {
        senderId,
        candidate: candidate.candidate.slice(0, 2048),
        sdpMid: candidate.sdpMid ? candidate.sdpMid.slice(0, 64) : null,
        sdpMLineIndex:
          typeof candidate.sdpMLineIndex === 'number' &&
          candidate.sdpMLineIndex >= 0 &&
          candidate.sdpMLineIndex <= 32
            ? candidate.sdpMLineIndex
            : null,
        usernameFragment: candidate.usernameFragment
          ? candidate.usernameFragment.slice(0, 256)
          : null,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore candidate write error if call already terminated
    }
  }

  subscribeCallDoc(
    callId: string,
    callback: (session: CallSignalingSession | null) => void
  ): () => void {
    return onSnapshot(
      doc(db, 'calls', callId),
      (snap) => {
        if (!snap.exists()) {
          callback(null);
          return;
        }
        callback(parseCallDoc(snap.id, snap.data() as Record<string, unknown>));
      },
      (error) => {
        if (auth.currentUser) console.warn('call doc snapshot error:', error);
      }
    );
  }

  subscribeRemoteIceCandidates(
    callId: string,
    remoteRole: 'caller' | 'callee',
    onCandidate: (candidate: IceCandidatePayload) => void
  ): () => void {
    const subCol = remoteRole === 'caller' ? 'callerCandidates' : 'calleeCandidates';
    return onSnapshot(
      collection(db, 'calls', callId, subCol),
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const data = change.doc.data();
            if (typeof data.candidate === 'string' && data.candidate.length > 0) {
              onCandidate({
                id: change.doc.id,
                senderId: String(data.senderId || ''),
                candidate: data.candidate,
                sdpMid: typeof data.sdpMid === 'string' ? data.sdpMid : null,
                sdpMLineIndex:
                  typeof data.sdpMLineIndex === 'number' ? data.sdpMLineIndex : null,
                usernameFragment:
                  typeof data.usernameFragment === 'string' ? data.usernameFragment : null,
              });
            }
          }
        });
      },
      (error) => {
        if (auth.currentUser) console.warn('ICE candidates snapshot error:', error);
      }
    );
  }

  subscribeIncomingCalls(
    currentUserId: string,
    callback: (incomingCalls: CallSignalingSession[]) => void
  ): () => void {
    const q = query(
      collection(db, 'calls'),
      where('participantIds', 'array-contains', currentUserId),
      limit(15)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const now = Date.now();
        const ringing = snapshot.docs
          .map((d) => parseCallDoc(d.id, d.data() as Record<string, unknown>))
          .filter((c): c is CallSignalingSession => {
            if (!c) return false;
            if (c.calleeId !== currentUserId) return false;
            if (c.status !== 'ringing') return false;
            // Ignore stale call documents older than 2 minutes
            if (c.createdAtMs > 0 && now - c.createdAtMs > 120_000) return false;
            return true;
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        callback(ringing);
      },
      (error) => {
        if (auth.currentUser) console.warn('incoming calls snapshot error:', error);
      }
    );
  }
}

export const callService = new CallService();

/**
 * Lightweight Web Audio synthesizer for incoming ringtone and outgoing ringback tone.
 */
export function startCallTone(mode: 'incoming' | 'outgoing'): () => void {
  if (typeof window === 'undefined') return () => {};
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  let intervalId: number | null = null;
  let stopped = false;

  const playPulse = () => {
    if (stopped) return;
    try {
      if (!ctx) {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;

      if (mode === 'incoming') {
        // Two-note pleasant incoming ringtone chime
        const freqs = [659.25, 880]; // E5 -> A5
        freqs.forEach((freq, i) => {
          if (!ctx) return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.16);
          gain.gain.setValueAtTime(0.001, now + i * 0.16);
          gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.16 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.16);
          osc.stop(now + i * 0.16 + 0.36);
        });
      } else {
        // Soft outgoing ringback tone
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.05, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.68);
      }
    } catch {
      // Ignore browser autoplay restrictions until user interaction
    }
  };

  playPulse();
  intervalId = window.setInterval(playPulse, mode === 'incoming' ? 1900 : 2800);

  return () => {
    stopped = true;
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    if (ctx) {
      void ctx.close().catch(() => {});
      ctx = null;
    }
  };
}
