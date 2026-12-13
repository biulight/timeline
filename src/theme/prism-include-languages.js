import includeLanguages from '@theme-original/prism-include-languages';
import {includeCommon} from '../prism-common';
import includeShine from '../vendor/shine/prism-shine';

export default function prismIncludeLanguages(Prism) {
  includeLanguages(Prism);
  includeCommon(Prism);
  includeShine(Prism);
}
