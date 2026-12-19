// Node tests use the example by default. esbuild replaces this module with the selected profile.
import { loadHome } from '../../config/load.mts';
export const profile = loadHome(process.env.TEST_HOME || 'example');
