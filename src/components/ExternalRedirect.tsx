import React, {useEffect} from 'react';
import Head from '@docusaurus/Head';

type Props = {
  to: string;
  productName?: string;
};

export default function ExternalRedirect({
  to,
  productName = 'Shine',
}: Props): React.JSX.Element {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);

  return (
    <>
      <Head>
        <meta httpEquiv="refresh" content={`0;url=${to}`} />
        <link rel="canonical" href={to} />
      </Head>
      <p>
        {productName} 手册已迁移到产品仓库。若页面没有自动跳转，请
        <a href={to}>打开新页面</a>。
      </p>
    </>
  );
}
