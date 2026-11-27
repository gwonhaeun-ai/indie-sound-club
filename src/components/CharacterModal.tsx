import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  AvatarState,
  HAT_OPTIONS,
  HatType,
  JACKET_PALETTE,
  PROP_OPTIONS,
  PropType,
  SCHEMA_LIMITS,
  SKIN_PALETTE,
} from '../types/metaverse';

interface Look {
  nickname: string;
  jacketColor: string;
  skinColor: string;
  hatType: HatType;
  propType: PropType;
  hasGlasses: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  avatar: AvatarState | null;
  onSave: (updates: Look) => Promise<void>;
}

function lookFrom(avatar: AvatarState | null): Look {
  return {
    nickname: avatar?.nickname || '인디리스너',
    jacketColor: avatar?.jacketColor || JACKET_PALETTE[0].hex,
    skinColor: avatar?.skinColor || SKIN_PALETTE[1].hex,
    hatType: avatar?.hatType || 'none',
    propType: avatar?.propType || 'drink',
    hasGlasses: avatar?.hasGlasses ?? false,
  };
}

/** 2D 미리보기: 정면에서 본 간단한 캐릭터 */
function AvatarPreview({ look }: { look: Look }) {
  return (
    <svg viewBox="0 0 120 160" className="w-28 h-36" aria-hidden="true">
      <ellipse cx="60" cy="152" rx="34" ry="5" fill="rgba(0,0,0,0.35)" />
      <rect x="44" y="104" width="13" height="44" rx="5" fill="#1e293b" />
      <rect x="63" y="104" width="13" height="44" rx="5" fill="#1e293b" />
      <rect x="36" y="62" width="48" height="50" rx="12" fill={look.jacketColor} />
      <rect x="25" y="66" width="12" height="38" rx="6" fill={look.jacketColor} />
      <rect x="83" y="66" width="12" height="38" rx="6" fill={look.jacketColor} />
      <circle cx="31" cy="106" r="6" fill={look.skinColor} />
      <circle cx="89" cy="106" r="6" fill={look.skinColor} />
      {look.propType === 'drink' && <path d="M83 88 h12 l-3 14 h-6 z" fill="#fbbf24" opacity="0.9" />}
      {look.propType === 'beer' && <rect x="86" y="84" width="6" height="18" rx="2" fill="#15803d" />}
      {look.propType === 'coffee' && <rect x="84" y="90" width="10" height="12" rx="2" fill="#f5f5f4" />}
      {look.propType === 'glowstick' && <rect x="87" y="76" width="4" height="26" rx="2" fill="#a3e635" />}
      <circle cx="60" cy="42" r="20" fill={look.skinColor} />
      <circle cx="53" cy="44" r="2" fill="#0f172a" />
      <circle cx="67" cy="44" r="2" fill="#0f172a" />
      {look.hasGlasses && (
        <g fill="none" stroke="#0f172a" strokeWidth="2">
          <circle cx="53" cy="44" r="5" />
          <circle cx="67" cy="44" r="5" />
          <path d="M58 44 h4" />
        </g>
      )}
      {look.hatType === 'beanie' && <path d="M39 38 a21 21 0 0 1 42 0 z" fill="#b45309" />}
      {look.hatType === 'cap' && (
        <g fill="#1d4ed8">
          <path d="M40 36 a20 18 0 0 1 40 0 z" />
          <rect x="56" y="32" width="30" height="5" rx="2" />
        </g>
      )}
      {look.hatType === 'bucket' && (
        <g fill="#a8a29e">
          <path d="M42 34 a18 16 0 0 1 36 0 z" />
          <rect x="34" y="32" width="52" height="5" rx="2" />
        </g>
      )}
      {look.hatType === 'headphones' && (
        <g>
          <path d="M38 42 a22 24 0 0 1 44 0" fill="none" stroke="#111827" strokeWidth="4" />
          <rect x="33" y="38" width="9" height="14" rx="3" fill="#111827" />
          <rect x="78" y="38" width="9" height="14" rx="3" fill="#111827" />
        </g>
      )}
    </svg>
  );
}

export function CharacterModal({ open, onClose, avatar, onSave }: Props) {
  const [look, setLook] = useState<Look>(() => lookFrom(avatar));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setLook(lookFrom(avatar));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const save = async () => {
    setSaving(true);
    try {
      await onSave(look);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const chip = (active: boolean) =>
    `px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="내 캐릭터 꾸미기"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0e121d] border border-white/10 rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display text-lg font-bold text-slate-100">내 캐릭터 꾸미기</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-[160px_minmax(0,1fr)] gap-6 p-6">
          <div className="flex flex-col items-center gap-2 bg-[#151b2b] rounded-xl py-5">
            <AvatarPreview look={look} />
            <p className="text-sm font-semibold text-slate-100 truncate max-w-full px-2">{look.nickname || '—'}</p>
          </div>

          <div className="space-y-5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">닉네임</span>
              <input
                type="text"
                value={look.nickname}
                maxLength={SCHEMA_LIMITS.NICKNAME_MAX}
                onChange={(e) => setLook({ ...look, nickname: e.target.value })}
                className="w-full px-3 py-2.5 text-sm bg-[#151b2b] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">재킷 색</span>
              <div className="flex flex-wrap gap-2">
                {JACKET_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => setLook({ ...look, jacketColor: c.hex })}
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center cursor-pointer ${
                      look.jacketColor === c.hex ? 'border-amber-400' : 'border-white/10'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {look.jacketColor === c.hex && <Check className="w-4 h-4 text-white drop-shadow" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">피부 톤</span>
              <div className="flex flex-wrap gap-2">
                {SKIN_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => setLook({ ...look, skinColor: c.hex })}
                    className={`w-9 h-9 rounded-full border-2 cursor-pointer ${
                      look.skinColor === c.hex ? 'border-amber-400' : 'border-white/10'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">모자</span>
              <div className="flex flex-wrap gap-1.5">
                {HAT_OPTIONS.map((h) => (
                  <button key={h.id} type="button" onClick={() => setLook({ ...look, hatType: h.id })} className={chip(look.hatType === h.id)}>
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">손에 든 것</span>
              <div className="flex flex-wrap gap-1.5">
                {PROP_OPTIONS.map((p) => (
                  <button key={p.id} type="button" onClick={() => setLook({ ...look, propType: p.id })} className={chip(look.propType === p.id)}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={look.hasGlasses}
                onChange={(e) => setLook({ ...look, hasGlasses: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
              안경 쓰기
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm text-slate-300 bg-white/5 hover:bg-white/10 rounded-lg cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !look.nickname.trim()}
            className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {saving ? '저장 중...' : '저장하기'}
          </button>
        </div>
      </div>
    </div>
  );
}
