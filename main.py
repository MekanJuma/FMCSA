import pandas as pd


def convert_txt_to_csv(input_txt, output_csv):
    df = pd.read_csv(input_txt, dtype=str, encoding="latin1")
    df.to_csv(output_csv, index=False)


def analyze_csv(input_csv):
    df = pd.read_csv(input_csv, dtype=str, encoding="latin1")
    print(f"Number of rows: {len(df)}")
    print("Column names:", list(df.columns))


def clean_csv(input_csv):
    yn_cols = [
        "HM_FLAG",
        "PC_FLAG",
        "PRIVATE_ONLY",
        "AUTHORIZED_FOR_HIRE",
        "EXEMPT_FOR_HIRE",
        "PRIVATE_PROPERTY",
        "PRIVATE_PASSENGER_BUSINESS",
        "PRIVATE_PASSENGER_NONBUSINESS",
        "MIGRANT",
        "US_MAIL",
        "FEDERAL_GOVERNMENT",
        "STATE_GOVERNMENT",
        "LOCAL_GOVERNMENT",
        "INDIAN_TRIBE",
        "OP_OTHER",
    ]
    
    carrier_operation_map = {
        "A": "Interstate",
        "B": "Intrastate Hazmat",
        "C": "Intrastate Non-Hazmat"
    }
    
    vmt_source_map = {
        "1": "Census",
        "2": "Safety Audit",
        "3": "Investigation"
    }
    
    df = pd.read_csv(input_csv, dtype=str)
    
    for col in yn_cols:
        if col in df.columns:
            df[col] = df[col].str.strip().str.upper().map({"Y": True, "N": False})
    
    if "CARRIER_OPERATION" in df.columns:
        df["CARRIER_OPERATION"] = (
            df["CARRIER_OPERATION"].str.strip().str.upper().map(carrier_operation_map)
        )
    
    if "VMT_SOURCE_ID" in df.columns:
        df["VMT_SOURCE_ID"] = (
            df["VMT_SOURCE_ID"].str.strip().map(vmt_source_map)
        )
    
    df.to_csv(input_csv, index=False)




if __name__ == "__main__":
    input_txt = "data/FMCSA_CENSUS1_2025Jul.txt"
    output_csv = "data/clean/FMCSA_CENSUS1_2025Jul.csv"

    # convert_txt_to_csv(input_txt, output_csv)
    # analyze_csv(output_csv)
    # clean_csv(output_csv)

    df = pd.read_csv(output_csv)
    print(df.describe())

