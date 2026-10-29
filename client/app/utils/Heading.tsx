import React, { FC } from "react";

interface HeadProps {
  // page name only — the " | Super 100" suffix is added here
  title: string;
  description: string;
  keywords?: string;
}

const BRAND = "Super 100";

const Heading: FC<HeadProps> = ({ title, description, keywords }) => {
  const fullTitle = title.includes(BRAND) ? title : `${title} | ${BRAND}`;
  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {keywords && <meta name="keywords" content={keywords} />}
    </>
  );
};

export default Heading;
