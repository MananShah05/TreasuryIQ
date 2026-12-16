-- Optional Oracle Database Free schema, not wired into the Python runtime.
CREATE TABLE treasury_positions (
 id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name VARCHAR2(100) NOT NULL, side VARCHAR2(9) CHECK(side IN ('asset','liability')) NOT NULL,
 currency CHAR(3) NOT NULL, amount NUMBER(20,6) CHECK(amount>0) NOT NULL,
 rate NUMBER(8,4) NOT NULL, maturity NUMBER(6) CHECK(maturity>=0) NOT NULL,
 duration NUMBER(10,4) CHECK(duration>=0) NOT NULL, liquid NUMBER(1) CHECK(liquid IN (0,1)) NOT NULL
);
CREATE OR REPLACE PROCEDURE rate_shock(p_bps IN NUMBER, p_impact OUT NUMBER) AS
BEGIN
 SELECT NVL(SUM(CASE side WHEN 'asset' THEN -1 ELSE 1 END * amount * duration * p_bps / 10000),0) INTO p_impact FROM treasury_positions;
END;
/
