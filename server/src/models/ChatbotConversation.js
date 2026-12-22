import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 6000 },
    at: { type: Date, default: Date.now },
    provider: { type: String, default: '' },
  },
  { _id: false },
);

const conversationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    sessionId: { type: String, required: true, unique: true, index: true },
    title: { type: String, default: 'New conversation', maxlength: 140 },
    messages: { type: [messageSchema], default: [] },
    provider: { type: String, default: 'demo' },
    isDemo: { type: Boolean, default: false },
    lastActivityAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true },
);

export const ChatbotConversation = mongoose.model('ChatbotConversation', conversationSchema);
export default ChatbotConversation;
