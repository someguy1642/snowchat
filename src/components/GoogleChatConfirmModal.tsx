import { Send, X } from 'lucide-react';
import { GoogleChatSpace } from '../types/chat';

interface GoogleChatConfirmModalProps {
  isOpen: boolean;
  space: GoogleChatSpace | null;
  messageText: string;
  isSending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function GoogleChatConfirmModal({
  isOpen,
  space,
  messageText,
  isSending,
  onCancel,
  onConfirm,
}: GoogleChatConfirmModalProps) {
  if (!isOpen || !space) return null;

  const spaceLabel = space.displayName || space.name;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-xl bg-[#18181B] border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <h3 className="text-base font-semibold text-white">
            Send Message to Google Chat?
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSending}
            className="p-1.5 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-zinc-300 leading-relaxed">
            This will post the following message on your behalf to the Google Chat space{' '}
            <span className="font-semibold text-white">{spaceLabel}</span>.
          </p>

          <div className="p-3 rounded-lg bg-[#09090B] border border-zinc-800 max-h-48 overflow-y-auto">
            <pre className="text-xs font-mono text-zinc-300 whitespace-pre-wrap break-words">
              {messageText}
            </pre>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSending}
              className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isSending}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Sending…' : 'Confirm & Send'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
