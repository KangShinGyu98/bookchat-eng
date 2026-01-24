import { useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db, setNickname } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import './Modal.css';

interface NicknameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function NicknameModal({ isOpen, onClose, onSuccess }: NicknameModalProps) {
  const { isAuthenticated, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const [nickname, setNicknameValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      showToast('Login required', 'warning');
      return;
    }

    const trimmedNickname = nickname.trim();
    if (!trimmedNickname) {
      showToast('Please enter a nickname', 'warning');
      return;
    }

    if (trimmedNickname.length > 50) {
      showToast('Nickname must be 50 characters or less', 'warning');
      return;
    }

    // Check for duplicate nickname
    try {
      const nicknameDocRef = doc(db, 'nicknames', trimmedNickname.toLowerCase());
      const snap = await getDoc(nicknameDocRef);
      if (snap.exists()) {
        showToast('This nickname is already in use', 'warning');
        return;
      }
    } catch (error) {
      console.error('Error checking nickname:', error);
    }

    setIsLoading(true);
    try {
      const res = await setNickname({ nickname: trimmedNickname });
      if (res.data.ok) {
        showToast('Nickname set successfully');
        await refreshProfile();
        onSuccess();
      }
    } catch (error: unknown) {
      const errorCode = (error as { code?: string }).code;
      switch (errorCode) {
        case 'functions/unauthenticated':
          showToast('Login required', 'warning');
          break;
        case 'functions/permission-denied':
          showToast('Login required to set nickname', 'warning');
          break;
        case 'functions/invalid-argument':
          showToast('Invalid nickname', 'warning');
          break;
        case 'functions/already-exists':
          showToast('This nickname is already in use', 'warning');
          break;
        default:
          showToast('Failed to set nickname', 'error');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleBackdropClick}>
      <div className="modal-container">
        {isLoading && (
          <div className="modal-loading-overlay">
            <div className="spinner"></div>
          </div>
        )}
        <div className="modal-header">
          <h2 className="modal-title">Set Your Nickname</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>
        <div className="modal-body">
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="nickname" className="form-label">
                Nickname
              </label>
              <input
                type="text"
                id="nickname"
                className="form-input"
                placeholder="Enter your nickname"
                value={nickname}
                onChange={(e) => setNicknameValue(e.target.value)}
                required
                maxLength={50}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={isLoading}
            >
              Set Nickname
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
