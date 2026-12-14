'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Check, Clock, Mic, RefreshCw, Square, X,
} from 'lucide-react';
import { blankDraft, parseNote } from '@/lib/voice';
import { useDb } from '@/lib/store';
import { awaitingVoice } from '@/lib/selectors';
import { fmtDateTime, naira, pct, timeAgo } from '@/lib/format';
import type { VoiceItem } from '@/lib/types';
import { Card, Confirm, Empty, Field, Modal, PageHead } from '@/components/ui';

type RecState = 'idle' | 'recording' | 'transcribing' | 'review';

type Extracted = VoiceItem['extracted'];

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function newRecognition(): Recognition | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

const statusBadge: Record<VoiceItem['status'], { tone: string; label: string }> = {
  awaiting: { tone: 'warn', label: 'Awaiting' },
  confirmed: { tone: 'ok', label: 'Confirmed' },
  rejected: { tone: 'danger', label: 'Rejected' },
};

export default function VoiceInboxPage() {
  const { db, actions } = useDb();
  const [recState, setRecState] = useState<RecState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [tick, setTick] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [liveText, setLiveText] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [draft, setDraft] = useState<VoiceItem | null>(null);
  const [editing, setEditing] = useState<{ item: VoiceItem; existing: boolean } | null>(null);
  const [filter, setFilter] = useState<'all' | VoiceItem['status']>('all');

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRef = useRef(false);
  const startRef = useRef(0);
  const urlRef = useRef<string | null>(null);
  const recogRef = useRef<Recognition | null>(null);
  const heardRef = useRef('');

  const awaiting = useMemo(() => awaitingVoice(db), [db]);
  const history = useMemo(
    () => [...db.voiceItems].sort((a, b) => b.at.localeCompare(a.at)),
    [db.voiceItems],
  );
  const shown = useMemo(
    () => (filter === 'all' ? history : history.filter(v => v.status === filter)),
    [history, filter],
  );
  const counts = useMemo(() => ({
    all: db.voiceItems.length,
    awaiting: awaiting.length,
    confirmed: db.voiceItems.filter(v => v.status === 'confirmed').length,
    rejected: db.voiceItems.filter(v => v.status === 'rejected').length,
  }), [db.voiceItems, awaiting.length]);

  useEffect(() => {
    if (recState !== 'recording') return;
    const a = setInterval(() => setSeconds(s => s + 1), 1000);
    const b = setInterval(() => setTick(t => t + 1), 140);
    return () => { clearInterval(a); clearInterval(b); };
  }, [recState]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    recogRef.current?.abort();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  function setAudio(url: string | null) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = url;
    setAudioUrl(url);
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }

  function buildDraft(transcript: string, durationSec: number): VoiceItem {
    return {
      id: `draft-${Date.now()}`,
      at: new Date().toISOString(),
      durationSec,
      ...parseNote(transcript),
      status: 'awaiting',
    };
  }

  function finishTranscription(transcript: string, durationSec: number) {
    const text = transcript.trim();
    heardRef.current = '';
    setLiveText('');
    if (!text) {
      setMicError('We did not catch any words. Try again a little closer to the mic.');
      setRecState('idle');
      return;
    }
    stopStream();
    const item = buildDraft(text, durationSec);
    setDraft(item);
    setEditing({ item, existing: false });
    setRecState('review');
  }

  function resetRecord() {
    stopStream();
    setAudio(null);
    setDraft(null);
    setLiveText('');
    setSeconds(0);
    setRecState('idle');
  }

  async function startRecording() {
    setMicError(null);
    setAudio(null);
    setDraft(null);
    setLiveText('');
    heardRef.current = '';

    const recog = newRecognition();
    if (!recog) {
      setMicError('This browser cannot transcribe speech. Use Chrome or Edge, or type the note instead.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Microphone access is unavailable in this browser. Use Chrome or Edge, or type the note instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelRef.current = false;
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stopStream();
        recorderRef.current = null;
        if (cancelRef.current) { cancelRef.current = false; return; }
        setAudio(URL.createObjectURL(new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })));
      };
      rec.start();
      recorderRef.current = rec;
      startRef.current = Date.now();

      recog.continuous = true;
      recog.interimResults = true;
      recog.lang = 'en-NG';
      recog.onresult = e => {
        let text = '';
        for (let i = 0; i < e.results.length; i++) text += `${e.results[i][0].transcript} `;
        heardRef.current = text.trim();
        setLiveText(heardRef.current);
      };
      recog.onerror = e => {
        if (e.error === 'not-allowed') setMicError('Microphone permission was denied.');
        else if (e.error && e.error !== 'no-speech' && e.error !== 'aborted') {
          setMicError('Speech recognition stopped. Try again, or type the note instead.');
        }
      };
      recog.onend = () => {
        recogRef.current = null;
        if (cancelRef.current) return;
        const duration = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        finishTranscription(heardRef.current, duration);
      };
      recogRef.current = recog;
      recog.start();

      setSeconds(0);
      setTick(0);
      setRecState('recording');
    } catch {
      setMicError('Microphone permission was denied or no microphone was found. Use Chrome or Edge, or type the note instead.');
    }
  }

  function stopRecording() {
    setRecState('transcribing');
    try { recogRef.current?.stop(); } catch { /* already stopped */ }
    recorderRef.current?.stop();
  }

  function cancelRecording() {
    cancelRef.current = true;
    heardRef.current = '';
    setLiveText('');
    try { recogRef.current?.abort(); } catch { /* already stopped */ }
    recogRef.current = null;
    recorderRef.current?.stop();
    stopStream();
    resetRecord();
  }

  function typeInstead() {
    setMicError(null);
    setAudio(null);
    const item: VoiceItem = {
      ...blankDraft(),
      id: `draft-${Date.now()}`,
      at: new Date().toISOString(),
      status: 'awaiting',
    };
    setDraft(item);
    setEditing({ item, existing: false });
    setRecState('review');
  }

  function saveReview(extracted: Extracted) {
    if (!editing) return;
    if (editing.existing) {
      actions.patchDb({
        voiceItems: db.voiceItems.map(v => (v.id === editing.item.id ? { ...v, extracted } : v)),
      });
      actions.confirmVoice(editing.item.id);
      actions.toast('Voice note confirmed and added to your ledger');
    } else {
      const id = actions.addVoiceItem({
        durationSec: editing.item.durationSec,
        transcript: editing.item.transcript,
        confidence: editing.item.confidence,
        extracted,
      });
      actions.confirmVoice(id);
      actions.toast('Voice note confirmed and added to your ledger');
      resetRecord();
    }
    setEditing(null);
  }

  function rejectReview() {
    if (!editing) return;
    if (editing.existing) {
      actions.rejectVoice(editing.item.id);
    } else {
      const id = actions.addVoiceItem({
        durationSec: editing.item.durationSec,
        transcript: editing.item.transcript,
        confidence: editing.item.confidence,
        extracted: editing.item.extracted,
      });
      actions.rejectVoice(id);
      resetRecord();
    }
    setEditing(null);
    actions.toast('Voice note rejected — nothing was added to your books');
  }

  const recording = recState === 'recording';

  return (
    <>
      <PageHead
        eyebrow="Speak. Review. Confirm."
        title="Voice inbox"
        subtitle="Speak in English or Pidgin and TradeSabi drafts the entry for you. Nothing reaches your ledger until you confirm it."
        actions={<span className="badge ok">Transcribed in this browser — audio never leaves your device</span>}
      />

      <div className="grid grid-side" style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="card-head" style={{ padding: '0 0 16px', borderBottom: 0 }}>
            <div>
              <h2>Record a note</h2>
              <p>Say what you sold, who bought it and how much they paid.</p>
            </div>
            <span className={`badge ${recording ? 'danger' : 'ok'}`}>
              {recording ? 'Recording' : recState === 'transcribing' ? 'Transcribing' : 'Ready'}
            </span>
          </div>

          <div className="stack" style={{ alignItems: 'center', padding: '8px 0 4px' }}>
            <button
              type="button"
              onClick={recording ? stopRecording : startRecording}
              disabled={recState === 'transcribing'}
              aria-label={recording ? 'Stop recording' : 'Start recording'}
              style={{
                width: 132, height: 132, borderRadius: '50%', border: 'none',
                display: 'grid', placeItems: 'center', color: '#fff',
                background: recording ? 'var(--danger)' : 'var(--brand)',
                boxShadow: recording ? '0 0 0 10px var(--danger-soft)' : '0 0 0 10px var(--brand-soft)',
                transition: 'box-shadow .2s ease, background .2s ease',
                opacity: recState === 'transcribing' ? 0.55 : 1,
              }}
            >
              {recording ? <Square size={40} /> : <Mic size={48} />}
            </button>

            {recording ? (
              <>
                <div className="row" style={{ height: 38, gap: 5 }}>
                  {[0, 1, 2, 3, 4, 5, 6].map(i => (
                    <span
                      key={i}
                      style={{
                        width: 6, borderRadius: 4, background: 'var(--brand)',
                        height: 8 + Math.abs(Math.sin(tick / 2 + i)) * 28,
                        transition: 'height .12s ease',
                      }}
                    />
                  ))}
                </div>
                <b className="mono" style={{ fontSize: 20 }}>{formatSeconds(seconds)}</b>
                <p className="small" style={{ margin: 0, textAlign: 'center', maxWidth: 380, minHeight: 20 }}>
                  {liveText || 'Listening…'}
                </p>
                <div className="row">
                  <button className="btn btn-secondary" onClick={cancelRecording}><X size={15} /> Cancel</button>
                  <button className="btn btn-primary" onClick={stopRecording}><Square size={14} /> Stop</button>
                </div>
              </>
            ) : recState === 'transcribing' ? (
              <div className="stack" style={{ width: '100%', maxWidth: 380 }}>
                <div className="row"><span className="loader" /> <span className="small muted">Finishing the transcript…</span></div>
                <p className="small" style={{ margin: 0 }}>{liveText || 'One moment.'}</p>
              </div>
            ) : (
              <>
                <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>
                  {recState === 'review'
                    ? 'Draft ready. Confirm or reject it in the review window.'
                    : 'Tap the mic and speak for 5–15 seconds.'}
                </p>
                <div className="row wrap" style={{ justifyContent: 'center' }}>
                  {recState === 'review' && draft && (
                    <button className="btn btn-primary" onClick={() => setEditing({ item: draft, existing: false })}>
                      <Check size={15} /> Review draft
                    </button>
                  )}
                  {recState === 'review' && (
                    <button className="btn btn-secondary" onClick={resetRecord}><RefreshCw size={15} /> Start over</button>
                  )}
                  <button className="btn btn-secondary" onClick={typeInstead}>Type it instead</button>
                </div>
              </>
            )}

            {audioUrl && (
              <div style={{ width: '100%', maxWidth: 460 }}>
                <audio controls src={audioUrl} style={{ width: '100%' }} />
                <span className="tiny muted">Your recording, kept on this device only.</span>
              </div>
            )}
            {micError && (
              <div className="note warn" role="alert" style={{ width: '100%', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <AlertTriangle size={15} />
                <span>{micError}</span>
              </div>
            )}
          </div>

          <div className="divider" />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="tiny muted">The score shows how much of the note we could fill in — always check the amount before confirming.</span>
            <Link href="/ledger" className="btn btn-ghost btn-sm">Open ledger</Link>
          </div>
        </Card>

        <Card>
          <div className="card-head">
            <div><h2>Awaiting confirmation</h2><p>These are not in your books yet</p></div>
            <span className="badge warn">{awaiting.length}</span>
          </div>
          {!awaiting.length ? (
            <Empty
              icon={<Mic size={18} />}
              title="Nothing awaiting review"
              body="New voice notes land here until you confirm or reject them."
            />
          ) : (
            <div>
              {awaiting.map(v => (
                <div key={v.id} className="list-row" style={{ alignItems: 'flex-start' }}>
                  <span className={`kpi-icon ${v.confidence < 0.8 ? 'warn' : ''}`} style={{ marginTop: 1 }}><Mic size={14} /></span>
                  <div className="grow">
                    <p className="small" style={{ margin: 0 }}>{v.transcript}</p>
                    <span className="cell-sub">
                      {timeAgo(v.at)} · {Math.round(v.confidence * 100)}% fields filled in
                    </span>
                    <div className="row" style={{ marginTop: 8 }}>
                      <span className="money small">{naira(v.extracted.qty * v.extracted.unitPrice)}</span>
                      <span className="badge" style={{ textTransform: 'capitalize' }}>{v.extracted.kind}</span>
                      <div className="grow" />
                      <button className="btn btn-primary btn-sm" onClick={() => setEditing({ item: v, existing: true })}>
                        Review
                      </button>
                      <RejectButton onConfirm={() => { actions.rejectVoice(v.id); actions.toast('Voice note rejected — nothing was added to your books'); }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <div><h2>Inbox history</h2><p>Confirmed and rejected voice notes</p></div>
          <span className="badge">{db.voiceItems.length} total</span>
        </div>
        <div style={{ padding: '14px 18px 0' }}>
          <div className="tabs">
            {(['all', 'awaiting', 'confirmed', 'rejected'] as const).map(f => (
              <button
                key={f}
                className={`tab ${filter === f ? 'active' : ''}`}
                style={{ textTransform: 'capitalize' }}
                onClick={() => setFilter(f)}
              >
                {f} <span className="muted">({counts[f]})</span>
              </button>
            ))}
          </div>
        </div>
        {!shown.length ? (
          <Empty
            icon={<Clock size={18} />}
            title={filter === 'all' ? 'No voice notes yet' : `No ${filter} voice notes`}
            body={filter === 'all'
              ? 'Record a note above and it will show up here after you review it.'
              : 'Switch the filter to see your other voice notes.'}
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data">
              <thead><tr><th>When</th><th>Transcript</th><th>Type</th><th>Amount</th><th>Filled</th><th>Status</th></tr></thead>
              <tbody>
                {shown.map(v => {
                  const badge = statusBadge[v.status];
                  return (
                    <tr key={v.id}>
                      <td>
                        <b className="small">{fmtDateTime(v.at)}</b>
                        <span className="cell-sub">{timeAgo(v.at)}</span>
                      </td>
                      <td className="truncate" style={{ maxWidth: 380, whiteSpace: 'normal' }}>{v.transcript}</td>
                      <td style={{ textTransform: 'capitalize' }}>{v.extracted.kind}</td>
                      <td className="money">{naira(v.extracted.qty * v.extracted.unitPrice)}</td>
                      <td className="small muted">{Math.round(v.confidence * 100)}%</td>
                      <td><span className={`badge ${badge.tone}`}>{badge.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <ReviewModal
          key={editing.item.id}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSave={saveReview}
          onReject={rejectReview}
        />
      )}
    </>
  );
}

function formatSeconds(s: number) {
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function RejectButton({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Reject</button>
      <Confirm
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={onConfirm}
        title="Reject this voice note?"
        body="It will be marked as rejected and nothing will be added to your ledger. This cannot be undone."
        danger
        confirmLabel="Reject note"
      />
    </>
  );
}

function ReviewModal({ item, onClose, onSave, onReject }: {
  item: VoiceItem;
  onClose: () => void;
  onSave: (extracted: Extracted) => void;
  onReject: () => void;
}) {
  const [kind, setKind] = useState<Extracted['kind']>(item.extracted.kind);
  const [description, setDescription] = useState(item.extracted.description);
  const [qty, setQty] = useState(String(item.extracted.qty));
  const [unitPrice, setUnitPrice] = useState(String(item.extracted.unitPrice));
  const [customerName, setCustomerName] = useState(item.extracted.customerName ?? '');
  const [amountPaid, setAmountPaid] = useState(String(item.extracted.amountPaid));
  const [confirmReject, setConfirmReject] = useState(false);

  const qtyNum = Number(qty) || 0;
  const priceNum = Number(unitPrice) || 0;
  const paidNum = Number(amountPaid) || 0;
  const total = qtyNum * priceNum;
  const balance = Math.max(0, total - paidNum);

  const warnings: string[] = [];
  if (priceNum <= 0) warnings.push('No unit price detected');
  if (qtyNum <= 0) warnings.push('Quantity looks wrong');
  if (item.confidence < 0.8) warnings.push('Some fields were unclear — please check the amount');
  if (kind === 'sale' && paidNum > total) warnings.push('Amount paid is more than the total');
  if (kind === 'expense' && paidNum !== total) warnings.push('Expense paid amount differs from the total');

  const valid = description.trim().length > 0 && qtyNum > 0 && priceNum > 0;
  const confidencePct = Math.round(item.confidence * 100);

  function submit() {
    if (!valid) return;
    onSave({
      kind,
      description: description.trim(),
      qty: qtyNum,
      unitPrice: priceNum,
      customerName: kind === 'sale' && customerName.trim() ? customerName.trim() : undefined,
      amountPaid: paidNum,
      productId: item.extracted.productId,
    });
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title="Review voice note"
        subtitle="Edit anything the transcription got wrong. Nothing is saved until you confirm."
        wide
        footer={<>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" onClick={() => setConfirmReject(true)}>Reject</button>
          <button className="btn btn-primary" onClick={submit} disabled={!valid}>
            <Check size={15} /> Confirm &amp; save
          </button>
        </>}
      >
        <div className="note" style={{ marginBottom: 16 }}>
          <b>Transcript:</b> {item.transcript}
        </div>

        <div className="grid grid-2" style={{ gap: 0 }}>
          <Field label="Type">
            <select className="select" value={kind} onChange={e => setKind(e.target.value as Extracted['kind'])}>
              <option value="sale">Sale</option>
              <option value="expense">Expense</option>
            </select>
          </Field>
          <Field label="Description">
            <input className="input" value={description} onChange={e => setDescription(e.target.value)} />
          </Field>
          <Field label="Quantity">
            <input className="input" type="number" min="1" step="1" value={qty} onChange={e => setQty(e.target.value)} />
          </Field>
          <Field label="Unit price (₦)" error={priceNum <= 0 ? 'No unit price detected' : undefined}>
            <input className="input" type="number" min="0" step="50" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} />
          </Field>
          {kind === 'sale' && (
            <Field label="Customer name" hint="Leave blank for a walk-in customer">
              <input className="input" value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="e.g. Chidi Okafor" />
            </Field>
          )}
          <Field label={kind === 'sale' ? 'Amount paid (₦)' : 'Amount paid (₦)'}>
            <input className="input" type="number" min="0" step="50" value={amountPaid} onChange={e => setAmountPaid(e.target.value)} />
          </Field>
        </div>

        <div className="row-between" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', marginBottom: 16 }}>
          <div>
            <span className="tiny muted">Computed total</span>
            <div className="money" style={{ fontSize: 20 }}>{naira(total)}</div>
          </div>
          {kind === 'sale' && (
            <div style={{ textAlign: 'right' }}>
              <span className="tiny muted">Balance (credit)</span>
              <div className={`money small ${balance > 0 ? '' : 'muted'}`}>{naira(balance)}</div>
            </div>
          )}
        </div>

        <div style={{ marginBottom: 14 }}>
          <div className="row-between" style={{ marginBottom: 5 }}>
            <span className="small muted">Fields filled in</span>
            <b className="small" style={{ color: item.confidence < 0.8 ? 'var(--warn)' : 'var(--ok)' }}>{confidencePct}%</b>
          </div>
          <div className="progress">
            <span style={{ width: `${pct(confidencePct, 100)}%`, background: item.confidence < 0.8 ? 'var(--warn)' : 'var(--brand)' }} />
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="note warn" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <AlertTriangle size={15} />
            <div>
              {warnings.map(w => <div key={w} className="small">{w}</div>)}
            </div>
          </div>
        )}
      </Modal>

      <Confirm
        open={confirmReject}
        onClose={() => setConfirmReject(false)}
        onConfirm={onReject}
        title="Reject this voice note?"
        body="It will be marked as rejected and nothing will be added to your ledger. This cannot be undone."
        danger
        confirmLabel="Reject note"
      />
    </>
  );
}
