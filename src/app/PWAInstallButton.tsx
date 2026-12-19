import {Download} from 'lucide-react';
import {useState} from 'react';
import {Button, Sheet} from '../ui';
import {usePWAInstall} from './usePWAInstall';

export function PWAInstallButton() {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        variant="secondary"
        leftIcon={<Download size={16} strokeWidth={1.75} />}
        onClick={() => void install()}
        aria-label="Install Shelf app"
      >
        Install
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="secondary"
          leftIcon={<Download size={16} strokeWidth={1.75} />}
          onClick={() => setShowIOSGuide(true)}
        >
          Install app
        </Button>
        <Sheet
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install on iPhone or iPad"
          desktopMode="modal"
        >
          <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
            <p className="type-body" style={{margin: 0}}>
              1. Tap the <strong>Share</strong> button in Safari.
            </p>
            <p className="type-body" style={{margin: 0}}>
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
          </div>
        </Sheet>
      </>
    );
  }

  return null;
}
