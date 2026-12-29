import * as gmail from './scenarios/gmail.mjs';
import * as outlook from './scenarios/outlook.mjs';
import * as paste from './scenarios/paste.mjs';
import * as proton from './scenarios/proton.mjs';
import * as yahoo from './scenarios/yahoo.mjs';
import * as batch from './scenarios/batch.mjs';
import * as spamcop from './scenarios/spamcop.mjs';
import * as setup from './scenarios/setup.mjs';

export const scenarios=[setup,gmail,outlook,yahoo,paste,proton,batch,spamcop];
