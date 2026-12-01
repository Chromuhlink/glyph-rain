import { data } from './context.mjs';
import { createControls } from './controls.mjs';
import { restoreSavedSettings } from './saved-settings.mjs';
import './controls.css';

import './example.mjs';

// Start with the settings captured from the live browser on November 16, 2026.
restoreSavedSettings(data);

createControls(data);
