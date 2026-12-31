import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { ChevronLeft, Search, Edit, Send, Paperclip, Camera, Mic } from 'lucide-react';

interface Contact {
  id: string;
  name: string;
  lastMessage: string;
  time: string;
  unread?: boolean;
  avatar?: string;
}

const contacts: Contact[] = [
  { id: 'daughter', name: 'Emma (Daughter)', lastMessage: 'Looking forward to Sunday!', time: '9:15 AM', unread: false },
  { id: 'dr-smith', name: 'Dr. Smith', lastMessage: 'See you at 2pm tomorrow!', time: '10:30 AM', unread: true },
  { id: 'pharmacy', name: 'CVS Pharmacy', lastMessage: 'Your prescription is ready', time: 'Yesterday' },
  { id: 'family', name: 'Family Group', lastMessage: 'Mom: Don\'t forget dinner Sunday', time: 'Yesterday' },
  { id: 'bank', name: 'SafeBank Alerts', lastMessage: 'Your balance is $1,234.56', time: 'Mon' },
];

const contactsReassessment: Contact[] = [
  { id: 'son', name: 'Michael (Son)', lastMessage: 'Let me know if you need anything!', time: '8:45 AM', unread: false },
  { id: 'dr-smith', name: 'Dr. Smith', lastMessage: 'See you at 2pm tomorrow!', time: '10:30 AM', unread: false },
  { id: 'pharmacy', name: 'CVS Pharmacy', lastMessage: 'Your prescription is ready', time: 'Yesterday' },
  { id: 'family', name: 'Family Group', lastMessage: 'Mom: Don\'t forget dinner Sunday', time: 'Yesterday' },
];

interface MessagesAppProps {
  onBack?: () => void;
  onContactSelect?: (contactId: string) => void;
  onSendMessage?: (message: string) => void;
  onMisclick?: () => void;
  onWrongContactNav?: (contactName: string) => void;
  onGoBackFromWrong?: () => void;
  validateMessage?: (text: string) => string | null;
  targetContact?: string;
  simpleMode?: boolean;
  showHint?: boolean;
  currentStep?: 'list' | 'conversation' | 'compose';
  variant?: 'reassessment';
}

export const MessagesApp: React.FC<MessagesAppProps> = ({
  onBack,
  onContactSelect,
  onSendMessage,
  onMisclick,
  onWrongContactNav,
  onGoBackFromWrong,
  validateMessage,
  targetContact = 'dr-smith',
  simpleMode = true,
  showHint = false,
  currentStep = 'list',
  variant,
}) => {
  const isReassessment = variant === 'reassessment';
  const contactList = isReassessment ? contactsReassessment : contacts;
  const [view, setView] = useState<'list' | 'conversation'>(currentStep === 'conversation' ? 'conversation' : 'list');
  const [selectedContact, setSelectedContact] = useState<Contact | null>(
    currentStep === 'conversation' ? contactList.find(c => c.id === targetContact) || null : null
  );
  const [messageText, setMessageText] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleContactTap = (contact: Contact) => {
    setSelectedContact(contact);
    setView('conversation');
    if (contact.id === targetContact) {
      onContactSelect?.(contact.id);
    } else {
      onWrongContactNav?.(contact.name);
    }
  };

  const handleSend = () => {
    if (!messageText.trim()) return;
    if (selectedContact?.id === targetContact) {
      if (validateMessage) {
        const error = validateMessage(messageText);
        if (error) {
          setValidationError(error);
          onMisclick?.();
          return;
        }
      }
      setValidationError(null);
      onSendMessage?.(messageText);
    } else {
      onMisclick?.();
    }
    setMessageText('');
  };

  const displayContacts = simpleMode ? contactList.slice(0, 4) : contactList;

  if (view === 'conversation' && selectedContact) {
    return (
      <div className="flex h-full flex-col bg-white">
        {/* Header */}
        <div className="flex items-center gap-3 border-b bg-gray-50 px-4 py-3">
          <button
            onClick={() => {
              const isWrong = selectedContact?.id !== targetContact;
              setView('list');
              if (isWrong) {
                onGoBackFromWrong?.();
              } else {
                onBack?.();
              }
            }}
            className="flex items-center text-blue-500 touch-target"
          >
            <ChevronLeft className="h-6 w-6" />
            <span className={simpleMode ? "text-base" : "text-sm"}>Back</span>
          </button>
          <div className="flex-1 text-center">
            <div className={cn("font-semibold text-gray-900", simpleMode ? "text-lg" : "text-base")}>
              {selectedContact.name}
            </div>
          </div>
          <div className="w-16" />
        </div>

        {/* Wrong-contact warning */}
        {selectedContact?.id !== targetContact && simpleMode && showHint && (
          <div className="border-b border-orange-200 bg-orange-50 px-4 py-2 text-center">
            <p className="text-xs font-semibold text-orange-700">
              Wrong contact — tap Back and select the correct person
            </p>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {(selectedContact?.id === 'daughter' || selectedContact?.id === 'son') ? (
            <>
              <div className="flex justify-end">
                <div className="max-w-[75%] rounded-2xl rounded-br-md bg-blue-500 px-4 py-2">
                  <p className={cn("text-white", simpleMode ? "text-base" : "text-sm")}>
                    Hi Emma! How are you?
                  </p>
                  <span className="mt-1 block text-right text-xs text-blue-200">9:10 AM</span>
                </div>
              </div>
              <div className="flex justify-start">
                <div className="max-w-[75%] rounded-2xl rounded-bl-md bg-gray-200 px-4 py-2">
                  <p className={cn("text-gray-900", simpleMode ? "text-base" : "text-sm")}>
                    I'm good! Looking forward to Sunday dinner.
                  </p>
                  <span className="mt-1 block text-xs text-gray-500">9:15 AM</span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex justify-start">
                <div className="max-w-[75%] rounded-2xl rounded-bl-md bg-gray-200 px-4 py-2">
                  <p className={cn("text-gray-900", simpleMode ? "text-base" : "text-sm")}>
                    Hello! Just confirming our appointment for tomorrow.
                  </p>
                  <span className="mt-1 block text-xs text-gray-500">10:28 AM</span>
                </div>
              </div>
              <div className="flex justify-start">
                <div className="max-w-[75%] rounded-2xl rounded-bl-md bg-gray-200 px-4 py-2">
                  <p className={cn("text-gray-900", simpleMode ? "text-base" : "text-sm")}>
                    See you at 2pm tomorrow!
                  </p>
                  <span className="mt-1 block text-xs text-gray-500">10:30 AM</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Input Area */}
        <div className={cn(
          "border-t bg-gray-50 p-3",
          simpleMode && showHint && "ring-2 ring-primary ring-inset animate-pulse"
        )}>
          <div className="flex items-center gap-2">
            {!simpleMode && (
              <>
                <button onClick={onMisclick} className="p-2 text-gray-500" aria-label="Attach photo">
                  <Camera className="h-6 w-6" />
                </button>
                <button onClick={onMisclick} className="p-2 text-gray-500" aria-label="Attach file">
                  <Paperclip className="h-6 w-6" />
                </button>
              </>
            )}
            
            <div className="flex-1">
              <input
                type="text"
                value={messageText}
                onChange={(e) => { setMessageText(e.target.value); setValidationError(null); }}
                placeholder="Type your message..."
                className={cn(
                  "w-full rounded-full border bg-white px-4 py-3 outline-none focus:border-blue-500",
                  simpleMode ? "text-base" : "text-sm",
                  validationError && "border-red-400"
                )}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              />
            </div>

            <button
              onClick={handleSend}
              disabled={!messageText.trim()}
              aria-label="Send message"
              className={cn(
                "flex items-center justify-center rounded-full p-3 transition-colors touch-target",
                messageText.trim()
                  ? "bg-blue-500 text-white"
                  : "bg-gray-200 text-gray-400"
              )}
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
          
          {validationError ? (
            <p className="mt-2 text-center text-xs font-semibold text-red-600">
              {validationError}
            </p>
          ) : simpleMode && (
            <p className="mt-2 text-center text-sm text-gray-500">
              Type your message and tap the blue send button
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <button onClick={onMisclick} className="text-blue-500" aria-label="Edit">
          <Edit className={cn(simpleMode ? "h-6 w-6" : "h-5 w-5")} />
        </button>
        <h1 className={cn("font-bold text-gray-900", simpleMode ? "text-xl" : "text-lg")}>
          Messages
        </h1>
        <button onClick={onMisclick} className="text-blue-500 touch-target" aria-label="Compose">
          <Edit className={cn(simpleMode ? "h-6 w-6" : "h-5 w-5")} />
        </button>
      </div>

      {/* Search */}
      {!simpleMode && (
        <div className="border-b px-4 py-2">
          <div className="flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2">
            <Search className="h-4 w-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Search"
              className="flex-1 bg-transparent text-sm outline-none"
              onClick={onMisclick}
            />
          </div>
        </div>
      )}

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto">
        {displayContacts.map((contact) => {
          const isTarget = contact.id === targetContact;
          
          return (
            <button
              key={contact.id}
              id={`contact-${contact.id}`}
              onClick={() => handleContactTap(contact)}
              className={cn(
                "flex w-full items-center gap-3 border-b px-4 py-4 text-left transition-colors hover:bg-gray-50",
                isTarget && showHint && "bg-blue-50 ring-2 ring-primary ring-inset"
              )}
            >
              <div className={cn(
                "flex items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-purple-500 font-semibold text-white",
                simpleMode ? "h-14 w-14 text-lg" : "h-12 w-12 text-base"
              )}>
                {contact.name.charAt(0)}
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className={cn(
                    "font-semibold text-gray-900",
                    simpleMode ? "text-lg" : "text-base",
                    contact.unread && "font-bold"
                  )}>
                    {contact.name}
                  </span>
                  <span className={cn(
                    "text-gray-500",
                    simpleMode ? "text-sm" : "text-xs"
                  )}>
                    {contact.time}
                  </span>
                </div>
                <p className={cn(
                  "truncate text-gray-500",
                  simpleMode ? "text-base" : "text-sm",
                  contact.unread && "font-medium text-gray-700"
                )}>
                  {contact.lastMessage}
                </p>
              </div>
              
              {contact.unread && (
                <div className="h-3 w-3 rounded-full bg-blue-500" />
              )}
            </button>
          );
        })}
      </div>

      {simpleMode && (
        <div className="border-t bg-blue-50 p-3 text-center">
          <p className="text-sm text-blue-700">
            {targetContact === 'son'
              ? 'Tap on "Michael (Son)" to open the conversation'
              : targetContact === 'daughter'
              ? 'Tap on "Emma (Daughter)" to open the conversation'
              : 'Tap on "Dr. Smith" to open the conversation'}
          </p>
        </div>
      )}
    </div>
  );
};
