import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Maximize2, X } from 'lucide-react';

export interface ExpandableTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  modalTitle?: string;
  modalHint?: string;
  onValueChange?: (value: string) => void;
}

export const ExpandableTextarea: React.FC<ExpandableTextareaProps> = ({
  modalTitle,
  modalHint,
  onValueChange,
  onChange,
  onClick,
  onKeyDown,
  value,
  defaultValue,
  className = '',
  disabled,
  placeholder,
  ...rest
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inlineRef = useRef<HTMLTextAreaElement>(null);
  const modalTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [resolvedTitle, setResolvedTitle] = useState(modalTitle || '');

  const currentText = String(value ?? defaultValue ?? '');

  const detectTitle = () => {
    if (modalTitle?.trim()) return modalTitle.trim();
    const wrapper = wrapperRef.current;
    if (wrapper) {
      const parent = wrapper.parentElement;
      const grandParent = parent?.parentElement;
      const labelEl =
        parent?.querySelector('label') || grandParent?.querySelector('label');
      const labelText = labelEl?.textContent?.trim();
      if (labelText) return labelText;
    }
    return placeholder?.slice(0, 60) || 'Édition du texte';
  };

  const openModal = () => {
    if (disabled) return;
    setResolvedTitle(detectTitle());
    setDraft(currentText);
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      const el = modalTextareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const handleConfirm = () => {
    if (onValueChange) {
      onValueChange(draft);
    }
    if (onChange) {
      const el = inlineRef.current;
      if (el) {
        const valueSetter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          'value'
        )?.set;
        valueSetter?.call(el, draft);
        const syntheticEvent = {
          target: el,
          currentTarget: el,
          type: 'change',
          bubbles: true,
          preventDefault: () => {},
          stopPropagation: () => {},
        } as unknown as React.ChangeEvent<HTMLTextAreaElement>;
        onChange(syntheticEvent);
      } else {
        onChange({
          target: { value: draft },
          currentTarget: { value: draft },
        } as unknown as React.ChangeEvent<HTMLTextAreaElement>);
      }
    }
    setIsOpen(false);
  };

  const handleCancel = () => {
    setIsOpen(false);
  };

  const wordCount = draft.trim() ? draft.trim().split(/\s+/).length : 0;
  const approxTokens = Math.ceil(draft.length / 3.7);

  return (
    <div ref={wrapperRef} className="relative group">
      <textarea
        ref={inlineRef}
        {...rest}
        readOnly
        disabled={disabled}
        value={value}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onClick={(e) => {
          onClick?.(e);
          if (!disabled) {
            e.preventDefault();
            openModal();
          }
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            openModal();
          }
        }}
        className={`${className} pr-8 cursor-pointer hover:brightness-110 transition-colors`}
      />
      {!disabled && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openModal();
          }}
          title="Ouvrir l’éditeur agrandi"
          className="absolute top-2 right-2 p-1 rounded-md bg-black/55 border border-white/10 text-slate-400 group-hover:text-white group-hover:border-white/25 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      )}

      {isOpen &&
        createPortal(
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleCancel();
            }}
            className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="story-surface-alt border story-border rounded-2xl max-w-4xl w-full p-5 sm:p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b story-border pb-3.5">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">{resolvedTitle}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                    <span>{draft.length} car.</span>
                    <span>·</span>
                    <span>{wordCount} mots</span>
                    <span>·</span>
                    <span>~{approxTokens} tokens</span>
                    {modalHint && (
                      <>
                        <span>·</span>
                        <span className="font-sans text-slate-300">{modalHint}</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="p-2 text-slate-400 hover:text-white rounded-lg bg-black/40 border story-border cursor-pointer shrink-0"
                  aria-label="Fermer l'éditeur"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <textarea
                ref={modalTextareaRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCancel();
                  } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleConfirm();
                  }
                }}
                placeholder={placeholder}
                className="w-full min-h-[46vh] max-h-[65vh] bg-black/50 border story-border rounded-xl p-4 text-sm sm:text-[15px] text-white leading-relaxed focus:outline-none focus:border-white/40 resize-y"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t story-border">
                <span className="text-[11px] text-slate-400">
                  Entrée : saut de ligne · Ctrl+Entrée : valider · Échap : annuler
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="px-4 py-2 story-surface border hover:brightness-125 text-slate-200 rounded-xl text-xs font-medium cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    className="px-5 py-2 story-accent-btn rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" /> Valider la saisie
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
