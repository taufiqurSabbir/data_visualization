import argparse
import sys
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description='Extract Moodle .mbz backup files')
    parser.add_argument('input', nargs='?', default='.', 
                       help='Input directory or file (default: current directory)')
    parser.add_argument('-o', '--output', default='extracted',
                       help='Output directory (default: ./extracted)')
    parser.add_argument('-r', '--recursive', action='store_true',
                       help='Recursively search for .mbz files')
    parser.add_argument('-v', '--verbose', action='store_true',
                       help='Verbose output')
    
    args = parser.parse_args()
    
    input_path = Path(args.input)
    output_dir = Path(args.output)
    output_dir.mkdir(exist_ok=True)
    
    if input_path.is_file() and input_path.suffix == '.mbz':
        # Single file
        files = [input_path]
    else:
        # Directory
        if args.recursive:
            files = list(input_path.rglob("*.mbz"))
        else:
            files = list(input_path.glob("*.mbz"))
    
    if not files:
        print(f"No .mbz files found in {input_path}")
        sys.exit(1)
    
    print(f"Found {len(files)} .mbz file(s)")
    
    for mbz_file in files:
        try:
            # Create extract path
            relative_path = mbz_file.relative_to(input_path) if input_path.is_dir() else mbz_file.name
            extract_path = output_dir / relative_path.with_suffix('')
            extract_path.parent.mkdir(parents=True, exist_ok=True)
            
            # Extract
            with zipfile.ZipFile(mbz_file, 'r') as zip_ref:
                zip_ref.extractall(extract_path)
            
            if args.verbose:
                print(f"Extracted: {mbz_file} -> {extract_path}")
            else:
                print(f"✓ {mbz_file.name}")
                
        except Exception as e:
            print(f"✗ Failed to extract {mbz_file}: {e}")

if __name__ == "__main__":
    import zipfile  # Import here for CLI
    main()