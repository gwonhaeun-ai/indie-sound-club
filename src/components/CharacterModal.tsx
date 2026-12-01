import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AvatarLook, AvatarState, SCHEMA_LIMITS } from '../types/metaverse';
import { LookEditor, LookPreview, defaultLook } from './LookEditor';

interface Props {
  open: boolean;
  onClose: () => void;
  avatar: AvatarState | null;
  onSave: (updates: AvatarLook) => Promise<void>;
}

function lookFrom(avatar: AvatarState | null): AvatarLook {
  return defaultLook({
    nickname: avatar?.nickname || '인디리스너',
    ...(avatar
      ? {
          jacketColor: avatar.jacketColor,
          skinColor: avatar.skinColor,
          hatType: avatar.hatType,
          propType: avatar.propType,
          hasGlasses: avatar.hasGlasses,
        }
      : {}),
    ...(avatar?.hairStyle ? { hairStyle: avatar.hairStyle } : {}),
    ...(avatar?.hairColor ? { hairColor: avatar.hairColor } : {}),
    ...(avatar?.pantsColor ? { pantsColor: avatar.pantsColor } : {}),
  });
}

export function CharacterModal({ open, onClose, avatar, onSave }: Props) {
  const [look, setLook] = useState<AvatarLook>(() => lookFrom(avatar));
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="내 캐릭터 꾸미기"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#0e121d] border border-white/10 rounded-2xl shadow-2xl"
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

        <div className="grid md:grid-cols-[240px_minmax(0,1fr)] gap-6 p-6">
          <div className="flex flex-col gap-2">
            <LookPreview look={look} className="h-[300px]" />
            <p className="text-center text-sm font-semibold text-slate-100 truncate">{look.nickname || '—'}</p>
          </div>
          <div className="space-y-4 min-w-0">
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
            <LookEditor look={look} onChange={setLook} />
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
