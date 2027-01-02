// The workflow calls this after checkout and again after fetching the references for publication.
import { git } from './git.mts';
import { releaseKind } from './release.mts';

const { GITHUB_REF_NAME: tag = '', GITHUB_SHA: tested = '' } = process.env;
const commit = (ref: string) => git('rev-parse', '--verify', ref + '^{commit}');
console.log(releaseKind(tag, tested, commit('HEAD'), commit('refs/tags/' + tag), commit('refs/remotes/origin/main')));
